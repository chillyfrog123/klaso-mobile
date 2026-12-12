use crate::{
    api::Session,
    data::{self, text},
};
use anyhow::{ensure, Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use regex::{Captures, Regex};
use reqwest::Url;
use serde_json::{json, Value};
use std::collections::HashSet;

const API: &str = "https://wiadomosci.librus.pl/api";

fn identifier(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

fn directory(items: &Value, groups: bool) -> Result<Value> {
    let list = if groups {
        &items["data"]["list"]
    } else {
        &items["receivers"]
    };
    let mut seen = HashSet::new();
    let mut options = Vec::new();
    let (id_field, name_field) = if groups {
        ("id", "name")
    } else {
        ("accountId", "label")
    };
    for item in list.as_array().context("Missing directory")? {
        let id = text(item, id_field);
        let name = text(item, name_field);
        // Councils and custom lists use a separate, non-staff directory.
        if groups
            && matches!(
                id.as_str(),
                "parentsCouncil"
                    | "schoolParentsCouncil"
                    | "customGroups"
                    | "sadmin"
                    | "classParents"
                    | "students"
                    | "parents"
            )
        {
            continue;
        }
        if identifier(&id) && !name.trim().is_empty() && seen.insert(id.clone()) {
            options.push(json!({
                "id":id, "name":name,
                "unavailable":item["availabilityStatus"]["isAvailable"] == false
            }));
        }
    }
    Ok(json!({"options":options}))
}

fn outgoing(request: &Value) -> Result<Value> {
    let subject = text(request, "subject");
    let body = text(request, "body");
    let ids = request["ids"].as_array().context("Missing recipients")?;
    ensure!(!subject.trim().is_empty() && !body.trim().is_empty() && (1..=50).contains(&ids.len()));
    let mut seen = HashSet::new();
    let mut receivers = Vec::new();
    for id in ids {
        let id = id.as_str().context("Invalid recipient")?;
        ensure!(identifier(id) && seen.insert(id));
        receivers.push(json!({"accountId": id}));
    }
    Ok(json!({
        "receivers":{"schoolReceivers":receivers},
        "topic":STANDARD.encode(subject.trim()),
        "content":STANDARD.encode(html_escape::encode_text(&body).as_bytes()),
        "storageId":null,"category":"normal"
    }))
}

fn detail(item: &Value) -> Result<Value> {
    let mut message = serde_json::to_value(data::message(item, true))?;
    let raw = text(item, "Message");
    let html = STANDARD
        .decode(raw.trim())
        .ok()
        .and_then(|b| String::from_utf8(b).ok())
        .unwrap_or(raw);
    // Keep the actual Librus redirect, even when the displayed text looks like another URL.
    // Only plain text crosses the bridge. Never render server HTML in the WebView.
    let anchor = Regex::new(
        r#"(?is)<a\s+[^>]*?\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>(.*?)</a\s*>"#,
    )?;
    let linked = anchor.replace_all(&html, |c: &Captures| {
        let href = c.get(1).or(c.get(2)).or(c.get(3)).unwrap().as_str();
        let label = &c[4];
        if !Url::parse(&html_escape::decode_html_entities(href))
            .is_ok_and(|u| matches!(u.scheme(), "https" | "http") && u.has_host())
        {
            return label.to_owned();
        }
        if Url::parse(label.trim()).is_ok() {
            format!(" {href} ")
        } else {
            format!("{label} {href} ")
        }
    });
    message["content"] = json!(data::plain_html(&linked));
    let ids: Vec<_> = item["attachments"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|a| text(a, "id"))
        .collect();
    message["attachmentIds"] = json!(ids);
    Ok(message)
}

fn download_link(response: &Value) -> Result<Value> {
    let data = &response["data"];
    let url = Url::parse(&text(data, "downloadLink"))?;
    ensure!(
        data["status"] == "ok"
            && url.scheme() == "https"
            && url.host_str() == Some("sandbox.librus.pl")
            && url.port().is_none()
            && url.username().is_empty()
            && url.password().is_none()
    );
    Ok(json!({"url":url.as_str()}))
}

pub fn dispatch(session: &Session, request: &Value) -> Result<Value> {
    let id = text(request, "id");
    match text(request, "op").as_str() {
        "detail" => detail(&session.message_data(&id)?),
        "directory" => {
            let group = text(request, "group");
            let path = if group.is_empty() {
                "types?includeClass=true".to_string()
            } else {
                ensure!(identifier(&group));
                format!("groups/school-employees?receiverType={group}")
            };
            directory(
                &session.get_url(&format!("{API}/receivers/{path}"))?,
                group.is_empty(),
            )
        }
        "attachment" => {
            let file = text(request, "file");
            ensure!(identifier(&id) && identifier(&file));
            download_link(&session.get_url(&format!("{API}/attachments/{file}/messages/{id}"))?)
        }
        "send" => {
            let payload = outgoing(request)?;
            // Renew using a safe read. Never replay a POST with an unknown outcome.
            session.get_url(&format!("{API}/me"))?;
            let response = session
                .client()
                .post(format!("{API}/messages"))
                .header("Origin", "https://wiadomosci.librus.pl")
                .header("Accept", "application/json")
                .json(&payload)
                .send()?;
            ensure!(response.status().is_success());
            let result: Value = response.json()?;
            ensure!(
                result["data"]["status"] == "sent"
                    && (result["errors"].is_null() || result["errors"] == json!([]))
            );
            Ok(json!({}))
        }
        _ => anyhow::bail!("Unknown operation"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn selects_staff_by_account_id() {
        let types = json!({"data":{"list":[
            {"id":"customGroups","name":"Grupy"},
            {"id":"teachers","name":"Nauczyciele"}
        ]}});
        let groups = directory(&types, true).unwrap();
        assert_eq!(groups["options"].as_array().unwrap().len(), 1);
        assert_eq!(groups["options"][0]["id"], "teachers");
        let people = json!({"receivers":[
            {"userId":"9","accountId":123,"label":"A","availabilityStatus":{"isAvailable":false}},
            {"userId":"9","accountId":"123","label":"A"},
            {"userId":"10","label":"B"}
        ]});
        assert_eq!(
            directory(&people, false).unwrap()["options"],
            json!([{"id":"123","name":"A","unavailable":true}])
        );
    }

    #[test]
    fn encodes_plain_text_and_checks_recipients() {
        let mut req = json!({"ids":["11","22"],"subject":" Żółć ","body":"a < b\n& c"});
        let post = outgoing(&req).unwrap();
        assert_eq!(post["receivers"]["schoolReceivers"][1]["accountId"], "22");
        assert_eq!(post["topic"], STANDARD.encode("Żółć"));
        assert_eq!(post["content"], STANDARD.encode("a &lt; b\n&amp; c"));
        for ids in [json!([]), json!(["11", "11"]), json!(["../"])] {
            req["ids"] = ids;
            assert!(outgoing(&req).is_err());
        }
    }
    #[test]
    fn keeps_redirect_and_file_identity() {
        let html = r#"<Message><Content><![CDATA[<a href="https://liblink.pl/ABC?a=1&amp;b=2">https://example.org</a><a href='javascript:alert(1)'>bad</a>]]></Content></Message>"#;
        let msg = detail(&json!({"Message":STANDARD.encode(html),"attachments":[{"id":123,"filename":"test.pdf"}]})).unwrap();
        assert!(text(&msg, "content").starts_with("https://liblink.pl/ABC?a=1&b=2"));
        assert!(!text(&msg, "content").contains("javascript:"));
        assert_eq!(msg["attachmentIds"][0], "123");
        for host in [
            "sandbox.librus.pl",
            "sandbox.librus.pl.example.org",
            "sandbox.librus.pl@evil.example",
        ] {
            assert_eq!(download_link(&json!({"data":{"status":"ok","downloadLink":format!("https://{host}/GetFile/abc")}})).is_ok(),host=="sandbox.librus.pl");
        }
    }
}

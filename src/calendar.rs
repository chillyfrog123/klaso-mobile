use crate::{data, i18n::tr};
use anyhow::{bail, Context, Result};
use chrono::{Datelike, Months, NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Test,
    Quiz,
    Homework,
    TeacherAbsence,
    Other,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct CalendarEvent {
    pub id: String,
    pub date: String,
    pub title: String,
    pub kind: String,
    pub category: Category,
    pub start: Option<String>,
    pub end: Option<String>,
    pub lesson: Option<String>,
    pub lesson_end: Option<String>,
    pub subject: String,
    pub description: String,
    pub teacher: Option<String>,
}

fn normalized(label: &str) -> String {
    label
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'ą' => 'a',
            'ć' => 'c',
            'ę' => 'e',
            'ł' => 'l',
            'ń' => 'n',
            'ó' => 'o',
            'ś' => 's',
            'ź' | 'ż' => 'z',
            c => c,
        })
        .collect()
}

fn label_category(label: &str) -> Category {
    let label = normalized(label);
    if ["kartkow", "quiz", "short test"]
        .iter()
        .any(|token| label.contains(token))
    {
        Category::Quiz
    } else if [
        "sprawdzian",
        "klasowk",
        "praca klasowa",
        "egzamin",
        "exam",
        "test",
    ]
    .iter()
    .any(|token| label.contains(token))
    {
        Category::Test
    } else if ["zadanie domowe", "praca domowa", "homework"]
        .iter()
        .any(|token| label.contains(token))
    {
        Category::Homework
    } else if label.contains("nieobecnosc nauczyciela")
        || label.contains("teacher absence")
        || label.contains("zwolnienie nauczyciela")
    {
        Category::TeacherAbsence
    } else {
        Category::Other
    }
}

fn first_text(row: &Value, keys: &[&str]) -> Option<String> {
    keys.iter()
        .map(|key| data::plain_html(&data::text(row, key)))
        .find(|value| !value.trim().is_empty())
}

fn ref_name(row: &Value, names: &HashMap<String, String>) -> String {
    if let Some(name) = row
        .as_str()
        .filter(|s| !s.bytes().all(|c| c.is_ascii_digit()))
    {
        return data::plain_html(name);
    }
    let resolved = first_text(row, &["Name", "CategoryName"]).unwrap_or_else(|| {
        let person = format!(
            "{} {}",
            data::text(row, "FirstName"),
            data::text(row, "LastName")
        );
        if person.trim().is_empty() {
            names
                .get(&data::text(row, "Id"))
                .cloned()
                .unwrap_or_default()
        } else {
            person.trim().into()
        }
    });
    data::plain_html(&resolved)
}

fn time(row: &Value, names: &[&str]) -> Option<String> {
    names.iter().find_map(|key| {
        let raw = data::text(row, key);
        ["%H:%M:%S", "%H:%M"].iter().find_map(|format| {
            NaiveTime::parse_from_str(raw.trim(), format)
                .ok()
                .map(|value| value.format("%H:%M").to_string())
        })
    })
}

fn date(row: &Value, keys: &[&str]) -> Option<NaiveDate> {
    keys.iter().find_map(|key| {
        let text = data::text(row, key);
        let text = text.trim();
        let day = text.split(['T', ' ']).next()?;
        if day.len() != 10 {
            return None;
        }
        NaiveDate::parse_from_str(day, "%Y-%m-%d").ok()
    })
}

fn lesson(row: &Value, names: &[&str]) -> Option<String> {
    names.iter().find_map(|key| {
        data::text(row, key)
            .parse::<u16>()
            .ok()
            .map(|v| v.to_string())
    })
}

pub fn month_start(day: NaiveDate) -> NaiveDate {
    day.with_day(1).expect("day 1 exists")
}

pub fn resource_id(row: &Value) -> Option<String> {
    let id = if row.is_object() {
        data::text(row, "Id")
    } else {
        data::scalar(row)
    };
    (!id.is_empty() && id.len() <= 20 && id.bytes().all(|c| c.is_ascii_digit())).then_some(id)
}

pub fn calendar_refs(index: &Value, key: &str) -> Result<Vec<String>> {
    let index = index
        .get("Calendar")
        .filter(|calendar| calendar.is_object())
        .context("Unexpected Librus calendar response")?;
    let Some(rows) = index.get(key).filter(|rows| !rows.is_null()) else {
        return Ok(vec![]);
    };
    let Some(rows) = rows.as_array() else {
        bail!("Unexpected Librus calendar references");
    };
    let mut seen = HashSet::new();
    Ok(rows
        .iter()
        .filter_map(resource_id)
        .filter(|id| seen.insert(id.clone()))
        .collect())
}

pub fn agenda_event(
    row: &Value,
    categories: &HashMap<String, String>,
    subjects: &HashMap<String, String>,
) -> Option<CalendarEvent> {
    let id = resource_id(row)?;
    let date = date(row, &["Date"])?;
    let description = first_text(row, &["Content", "Description", "Text"]).unwrap_or_default();
    let subject = ref_name(&row["Subject"], subjects);
    let kind = ref_name(&row["Category"], categories);
    let title = first_text(row, &["Title", "Topic", "Name"]).unwrap_or_else(|| {
        match (kind.is_empty(), subject.is_empty()) {
            (false, false) => format!("{kind}: {subject}"),
            (false, true) => kind.clone(),
            (true, false) => subject.clone(),
            _ => tr!("Wydarzenie", "Event").into(),
        }
    });
    let category = match label_category(&kind) {
        Category::Other => label_category(&format!("{title} {description}")),
        category => category,
    };
    let mut start = time(row, &["TimeFrom", "Time"]);
    let mut end = time(row, &["TimeTo"]);
    if start.as_deref() == Some("00:00") && end.as_deref().is_none_or(|v| v == "00:00") {
        start = None;
        end = None;
    }
    Some(CalendarEvent {
        id: format!("agenda:{id}"),
        date: date.to_string(),
        title,
        kind,
        category,
        start,
        end,
        lesson: lesson(row, &["LessonNo", "LessonNoFrom"]),
        lesson_end: lesson(row, &["LessonNoTo"]),
        subject,
        description,
        teacher: None,
    })
}

// A stale or unrelated response is not a valid match for a class-scoped reference.
pub fn teacher_detail<'a>(detail: &'a Value, id: &str) -> Option<&'a Value> {
    let matches_id = |row: &&Value| resource_id(row).as_deref() == Some(id);
    detail
        .get("TeacherFreeDay")
        .filter(matches_id)
        .or_else(|| {
            detail["TeacherFreeDays"]
                .as_array()?
                .iter()
                .find(matches_id)
        })
        .or_else(|| Some(detail).filter(matches_id))
}

pub fn teacher_events(
    row: &Value,
    id: &str,
    month: NaiveDate,
    teachers: &HashMap<String, String>,
    types: &HashMap<String, String>,
) -> Vec<CalendarEvent> {
    let Some(from) = date(row, &["DateFrom", "Date", "StartDate"]) else {
        return vec![];
    };
    let to = date(row, &["DateTo", "EndDate"]).unwrap_or(from);
    let Some(last) = month
        .checked_add_months(Months::new(1))
        .and_then(|next| next.pred_opt())
    else {
        return vec![];
    };
    let lower = from.max(month);
    let upper = to.min(last);
    let teacher = ref_name(&row["Teacher"], teachers);
    let kind = ref_name(&row["Type"], types);
    let default = tr!("Nieobecność nauczyciela", "Teacher absence");
    let title = if teacher.is_empty() {
        default.to_owned()
    } else {
        format!("{default}: {teacher}")
    };
    let description = first_text(row, &["Content", "Description", "Reason"]).unwrap_or_default();
    lower
        .iter_days()
        .take_while(|day| *day <= upper)
        .map(|day| CalendarEvent {
            id: format!("teacher-absence:{id}:{day}"),
            date: day.to_string(),
            title: title.clone(),
            kind: if kind.is_empty() {
                default.to_owned()
            } else {
                kind.clone()
            },
            category: Category::TeacherAbsence,
            start: (day == from).then(|| time(row, &["TimeFrom"])).flatten(),
            end: (day == to).then(|| time(row, &["TimeTo"])).flatten(),
            lesson: lesson(row, &["LessonNo", "LessonNoFrom"]),
            lesson_end: lesson(row, &["LessonNoTo"]),
            subject: String::new(),
            description: description.clone(),
            teacher: (!teacher.is_empty()).then(|| teacher.clone()),
        })
        .collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn agenda_uses_school_categories_and_preserves_lesson_and_time() {
        let categories = HashMap::from([("9".into(), "Inne".into())]);
        let subjects = HashMap::from([("7".into(), "Matematyka".into())]);
        let event = agenda_event(
            &json!({
                "Id": 22, "Date":"2026-12-03", "TimeFrom":"09:05:00", "TimeTo":"09:50",
                "Content":"<b>Kartkówka</b> z ułamków", "LessonNo":"2",
                "Category":{"Id":9}, "Subject":{"Id":7}
            }),
            &categories,
            &subjects,
        )
        .unwrap();
        assert_eq!(
            (event.category, event.start.as_deref(), event.end.as_deref()),
            (Category::Quiz, Some("09:05"), Some("09:50"))
        );
        assert_eq!(
            (
                event.lesson.as_deref(),
                event.subject.as_str(),
                event.description.as_str()
            ),
            (Some("2"), "Matematyka", "Kartkówka z ułamków")
        );
    }

    #[test]
    fn teacher_details_must_match_the_reference() {
        let detail =
            json!({"TeacherFreeDays": [{"Id": "33"}, {"Id": "51", "DateFrom":"2026-12-03"}]});
        assert_eq!(
            teacher_detail(&detail, "51").unwrap()["DateFrom"],
            "2026-12-03"
        );
        assert!(teacher_detail(&detail, "52").is_none());
        assert!(teacher_detail(&json!({"TeacherFreeDay": {"Id": "51"}}), "33").is_none());
    }

    #[test]
    fn only_valid_calendar_references_are_used_and_absences_are_clipped_to_month() {
        let index = json!({"Calendar":{"TeacherFreeDays":[{"Id":2,"Url":"https://untrusted.invalid/"},{"Id":"2"},{"Id":"../3"},{"Id":"3"}]}});
        assert_eq!(
            calendar_refs(&index, "TeacherFreeDays").unwrap(),
            ["2", "3"]
        );
        let month = NaiveDate::from_ymd_opt(2026, 12, 1).unwrap();
        let rows = teacher_events(
            &json!({"Id":2,"Teacher":{"Name":"Anna Test"},"DateFrom":"2026-11-30","DateTo":"2026-12-02","LessonNoFrom":2,"LessonNoTo":4}),
            "2",
            month,
            &HashMap::new(),
            &HashMap::new(),
        );
        assert_eq!(
            rows.iter()
                .map(|event| event.date.as_str())
                .collect::<Vec<_>>(),
            ["2026-12-01", "2026-12-02"]
        );
        assert_eq!(
            (
                rows[0].category,
                rows[0].teacher.as_deref(),
                rows[0].lesson.as_deref(),
                rows[0].lesson_end.as_deref()
            ),
            (
                Category::TeacherAbsence,
                Some("Anna Test"),
                Some("2"),
                Some("4")
            )
        );
    }
}

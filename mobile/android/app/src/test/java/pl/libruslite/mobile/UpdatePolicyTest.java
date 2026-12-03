package pl.libruslite.mobile;

import org.junit.Test;
import static org.junit.Assert.*;

public class UpdatePolicyTest {
    @Test public void restrictsReleaseTagsToTheirChannel() {
        assertEquals("main", UpdatePolicy.Channel.parse("stable").branch);
        assertEquals("nightly", UpdatePolicy.Channel.parse("nightly").branch);
        assertThrows(IllegalArgumentException.class, () -> UpdatePolicy.Channel.parse("develop"));
        assertEquals("0.1.9", UpdatePolicy.releaseVersion("v0.1.9", false, false, UpdatePolicy.Channel.STABLE));
        assertEquals("0.1.9.1", UpdatePolicy.releaseVersion("v0.1.9.1-nightly", false, true, UpdatePolicy.Channel.NIGHTLY));
        assertNull(UpdatePolicy.releaseVersion("v0.1.9", false, true, UpdatePolicy.Channel.NIGHTLY));
        assertNull(UpdatePolicy.releaseVersion("v0.1.9-nightly", false, false, UpdatePolicy.Channel.STABLE));
        assertNull(UpdatePolicy.releaseVersion("v0.1.9-nightly", true, true, UpdatePolicy.Channel.NIGHTLY));
        assertNull(UpdatePolicy.releaseVersion("v0.1.9-nightly", false, false, UpdatePolicy.Channel.NIGHTLY));
        assertFalse(UpdatePolicy.newer("0.1.8.2", "0.1.9.1"));
    }

    @Test public void verifiesGraphAncestryRatherThanTrustingReleaseLabels() {
        String tag = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        String wrong = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        assertTrue(UpdatePolicy.onBranch(tag, tag, "ahead"));
        assertTrue(UpdatePolicy.onBranch(tag, tag, "identical"));
        assertFalse(UpdatePolicy.onBranch(tag, tag, "diverged"));
        assertFalse(UpdatePolicy.onBranch(tag, tag, "behind"));
        assertFalse(UpdatePolicy.onBranch(tag, wrong, "ahead"));
        assertTrue(UpdatePolicy.targetBranch("nightly", tag, UpdatePolicy.Channel.NIGHTLY));
        assertFalse(UpdatePolicy.targetBranch("main", tag, UpdatePolicy.Channel.NIGHTLY));
        assertFalse(UpdatePolicy.targetBranch("nightly", tag, UpdatePolicy.Channel.STABLE));
        assertTrue(UpdatePolicy.targetBranch("main", tag, UpdatePolicy.Channel.STABLE));
        assertTrue(UpdatePolicy.targetBranch(tag, tag, UpdatePolicy.Channel.STABLE));
        assertFalse(UpdatePolicy.targetBranch(wrong, tag, UpdatePolicy.Channel.STABLE));
        String api = "https://api.github.com/repos/chillyfrog123/klaso-mobile";
        assertTrue(UpdatePolicy.metadataUrl(api + "/git/ref/heads/nightly"));
        assertTrue(UpdatePolicy.metadataUrl(api + "/git/ref/tags/v0.1.9.1-nightly"));
        assertTrue(UpdatePolicy.metadataUrl(api + "/compare/" + tag + "..." + wrong + "?per_page=1"));
        assertFalse(UpdatePolicy.metadataUrl(api + "/git/ref/heads/develop"));
        assertFalse(UpdatePolicy.metadataUrl(api + "/git/ref/tags/v0.1.9%2Fdevelop"));
        assertFalse(UpdatePolicy.metadataUrl(api + "/releases?per_page=30&more=true"));
        assertFalse(UpdatePolicy.transportUrl(api + "/git/ref/heads/main"));
    }

    @Test public void comparesNumericStableVersionsAndBlocksDowngrades() {
        assertTrue(UpdatePolicy.newer("v0.1.10", "0.1.9"));
        assertTrue(UpdatePolicy.newer("1.0.0", "0.99.99"));
        assertFalse(UpdatePolicy.newer("v0.1.2", "0.1.2"));
        assertFalse(UpdatePolicy.newer("0.1.1", "0.1.2"));
        assertTrue(UpdatePolicy.newer("v0.1.7.2", "0.1.7"));
        assertTrue(UpdatePolicy.newer("v0.1.8", "0.1.7.2"));
        assertTrue(UpdatePolicy.newer("0.1.7.10", "0.1.7.2"));
        assertFalse(UpdatePolicy.newer("0.1.7", "0.1.7.2"));
        assertFalse(UpdatePolicy.newer("0.1.7.0", "0.1.7"));
        for (String invalid : new String[]{"v0.1.3-beta", "0.1", "01.2.3", "1.2.3.4.5", "1.2.3.04", "1.2.99999999999999999999"}) {
            try { UpdatePolicy.version(invalid); fail(invalid); }
            catch (IllegalArgumentException expected) { /* rejected */ }
        }
    }

    @Test public void selectsOnlyMatchingArm64ApksAndFullSha256Digests() {
        assertTrue(UpdatePolicy.assetName("klaso-mobile-0.1.3-arm64-debug.apk", "0.1.3"));
        assertTrue(UpdatePolicy.assetName("klaso-mobile-0.1.3-arm64-release.apk", "0.1.3"));
        assertFalse(UpdatePolicy.assetName("klaso-mobile-0.1.2-arm64-debug.apk", "0.1.3"));
        assertFalse(UpdatePolicy.assetName("klaso-mobile-0.1.3-x86.apk", "0.1.3"));
        assertTrue(UpdatePolicy.digest("sha256:" + new String(new char[64]).replace('\0', 'a')));
        assertFalse(UpdatePolicy.digest("sha256:abc"));
        assertFalse(UpdatePolicy.digest("null"));
    }

    @Test public void rejectsForeignAssetsAndInsecureRedirects() {
        String name = "klaso-mobile-0.1.3-arm64-debug.apk";
        String url = "https://github.com/chillyfrog123/klaso-mobile/releases/download/v0.1.3/" + name;
        assertTrue(UpdatePolicy.releaseUrl(url, "v0.1.3", name));
        assertFalse(UpdatePolicy.releaseUrl(url.replace("klaso-mobile/releases", "other/releases"), "v0.1.3", name));
        assertFalse(UpdatePolicy.releaseUrl(url + "?redirect=bad", "v0.1.3", name));
        assertFalse(UpdatePolicy.releaseUrl(url.replace("https:", "http:"), "v0.1.3", name));
        assertTrue(UpdatePolicy.transportUrl("https://release-assets.githubusercontent.com/github-production-release-asset/test?token=x"));
        for (String invalid : new String[]{"https://evil.example/update.apk", "http://github.com/a", "https://github.com.evil.example/a", "https://github.com@evil.example/a", "https://api.github.com/repos/other/repo/releases/latest", "https://objects.githubusercontent.com:8443/a"}) {
            assertFalse(invalid, UpdatePolicy.transportUrl(invalid));
        }
    }
}

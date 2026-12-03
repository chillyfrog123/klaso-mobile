package pl.libruslite.mobile;

import java.net.URI;
import java.util.regex.Pattern;

/** Validation shared by release discovery and installation. */
final class UpdatePolicy {
    static final String REPOSITORY = "chillyfrog123/klaso-mobile";
    private static final Pattern VERSION = Pattern.compile("v?(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(?:\\.(0|[1-9][0-9]*))?");
    private static final String TAG_SUFFIX = "-nightly";
    private static final String API_BASE = "/repos/" + REPOSITORY;
    private static final Pattern SHA = Pattern.compile("[0-9a-f]{40}");

    enum Channel {
        STABLE("main"), NIGHTLY("nightly");
        final String branch;
        Channel(String branch) { this.branch = branch; }

        static Channel parse(String name) {
            if (name == null || "stable".equals(name)) return STABLE; // Older frontend callers default to stable.
            if ("nightly".equals(name)) return NIGHTLY;
            throw new IllegalArgumentException("channel");
        }
    }

    private UpdatePolicy() {}

    static String releaseVersion(String tag, boolean draft, boolean prerelease, Channel channel) {
        if (draft || tag == null || prerelease != (channel == Channel.NIGHTLY)) return null;
        if (channel == Channel.NIGHTLY) {
            if (!tag.startsWith("v") || !tag.endsWith(TAG_SUFFIX)) return null;
            tag = tag.substring(0, tag.length() - TAG_SUFFIX.length());
        }
        try { return version(tag); }
        catch (IllegalArgumentException ignored) { return null; }
    }

    static boolean targetBranch(String target, String tagCommit, Channel channel) {
        // Require an explicit channel target, or the exact tag SHA used by existing stable releases.
        return channel.branch.equals(target) || (channel == Channel.STABLE && sha(target) && target.equals(tagCommit));
    }

    static boolean sha(String value) { return value != null && SHA.matcher(value).matches(); }

    static boolean onBranch(String tagCommit, String mergeBase, String status) {
        return sha(tagCommit) && tagCommit.equals(mergeBase) && ("ahead".equals(status) || "identical".equals(status));
    }

    static String version(String value) {
        if (value == null || !VERSION.matcher(value).matches()) throw new IllegalArgumentException("version");
        String normalized = value.startsWith("v") ? value.substring(1) : value;
        for (String part : normalized.split("\\.")) Long.parseLong(part);
        return normalized;
    }

    static boolean newer(String candidate, String current) {
        String[] next = version(candidate).split("\\.");
        String[] installed = version(current).split("\\.");
        for (int index = 0; index < Math.max(next.length, installed.length); index++) {
            long nextPart = index < next.length ? Long.parseLong(next[index]) : 0;
            long installedPart = index < installed.length ? Long.parseLong(installed[index]) : 0;
            int comparison = Long.compare(nextPart, installedPart);
            if (comparison != 0) return comparison > 0;
        }
        return false;
    }

    static boolean assetName(String name, String version) {
        String prefix = "klaso-mobile-" + version(version) + "-arm64";
        return name.equals(prefix + ".apk") || name.equals(prefix + "-debug.apk") || name.equals(prefix + "-release.apk");
    }

    static boolean digest(String value) {
        return value != null && value.matches("sha256:[0-9a-fA-F]{64}");
    }

    static boolean releaseUrl(String value, String tag, String name) {
        try {
            URI uri = new URI(value);
            return safeHttps(uri) && "github.com".equals(uri.getHost()) &&
                uri.getPath().equals("/" + REPOSITORY + "/releases/download/" + tag + "/" + name) &&
                uri.getQuery() == null && uri.getFragment() == null;
        } catch (Exception ignored) { return false; }
    }

    static boolean transportUrl(String value) {
        try {
            URI uri = new URI(value);
            if (!safeHttps(uri)) return false;
            String host = uri.getHost();
            return ("github.com".equals(host) && uri.getPath().startsWith("/" + REPOSITORY + "/releases/download/")) ||
                "release-assets.githubusercontent.com".equals(host) || "objects.githubusercontent.com".equals(host);
        } catch (Exception ignored) { return false; }
    }

    static boolean metadataUrl(String value) {
        try {
            URI uri = new URI(value);
            if (!safeHttps(uri) || !"api.github.com".equals(uri.getHost()) || uri.getFragment() != null ||
                !uri.getRawPath().equals(uri.getPath()) || !uri.getPath().startsWith(API_BASE + "/")) return false;
            String path = uri.getPath().substring(API_BASE.length());
            String query = uri.getRawQuery();
            if (path.equals("/releases")) return "per_page=30".equals(query);
            if (path.matches("/compare/[0-9a-f]{40}\\.\\.\\.[0-9a-f]{40}")) return "per_page=1".equals(query);
            return query == null && (path.matches("/git/ref/heads/(main|nightly)") ||
                path.matches("/git/ref/tags/v?[0-9]+(\\.[0-9]+){2,3}(-nightly)?") ||
                path.matches("/git/tags/[0-9a-f]{40}"));
        } catch (Exception ignored) { return false; }
    }

    private static boolean safeHttps(URI uri) {
        return "https".equals(uri.getScheme()) && uri.getUserInfo() == null &&
            (uri.getPort() == -1 || uri.getPort() == 443);
    }
}

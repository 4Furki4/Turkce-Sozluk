import {
    INDEXABLE_STATIC_ROUTE_KEYS,
    escapeXml,
    getAnnouncementCanonicalUrl,
    getGalatiMeshurCanonicalUrl,
    getStaticRouteCanonicalUrl,
} from "@/src/lib/seo-utils";
import {
    getPublishedAnnouncementSitemapEntries,
    getPublishedGalatiMeshurSitemapEntries,
} from "@/src/lib/seo-word-index";

export const dynamic = "force-dynamic";

export async function GET() {
    const [galatiEntries, announcementEntries] = await Promise.all([
        getPublishedGalatiMeshurSitemapEntries().catch((error) => {
            console.error("Failed to load galati-meshur sitemap entries", error);
            return [];
        }),
        getPublishedAnnouncementSitemapEntries().catch((error) => {
            console.error("Failed to load announcement sitemap entries", error);
            return [];
        }),
    ]);

    const urls = [
        ...INDEXABLE_STATIC_ROUTE_KEYS.map((routeKey) => getStaticRouteCanonicalUrl(routeKey, "tr")),
        ...galatiEntries.map(({ id }) => getGalatiMeshurCanonicalUrl(id, "tr")),
        ...announcementEntries.map(({ slug }) => getAnnouncementCanonicalUrl(slug, "tr")),
    ];

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

    for (const url of urls) {
        xml += `<url><loc>${escapeXml(url)}</loc></url>\n`;
    }

    xml += "</urlset>";

    return new Response(xml, {
        headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
        },
    });
}

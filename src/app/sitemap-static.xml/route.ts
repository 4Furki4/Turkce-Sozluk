import {
    INDEXABLE_STATIC_ROUTE_KEYS,
    escapeXml,
    getAnnouncementCanonicalUrl,
    getConceptCanonicalUrl,
    getGalatiMeshurCanonicalUrl,
    getStaticRouteCanonicalUrl,
} from "@/src/lib/seo-utils";
import {
    getPublishedAnnouncementSitemapEntries,
    getPublishedGalatiMeshurSitemapEntries,
} from "@/src/lib/seo-word-index";
import { getPublishedConceptPageSitemapEntries } from "@/src/server/concept-pages";

export const dynamic = "force-dynamic";

export async function GET() {
    const [galatiEntries, announcementEntries, conceptEntries] = await Promise.all([
        getPublishedGalatiMeshurSitemapEntries().catch((error) => {
            console.error("Failed to load galati-meshur sitemap entries", error);
            return [];
        }),
        getPublishedAnnouncementSitemapEntries().catch((error) => {
            console.error("Failed to load announcement sitemap entries", error);
            return [];
        }),
        getPublishedConceptPageSitemapEntries().catch((error) => {
            console.error("Failed to load concept page sitemap entries", error);
            return [];
        }),
    ]);

    const urls = [
        ...INDEXABLE_STATIC_ROUTE_KEYS.map((routeKey) => getStaticRouteCanonicalUrl(routeKey, "tr")),
        ...conceptEntries.map(({ slug }) => getConceptCanonicalUrl(slug, "tr")),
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

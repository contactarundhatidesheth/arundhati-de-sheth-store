import { NextResponse } from 'next/server';
import { requireD1 } from '@/lib/d1';
import { revalidatePath } from 'next/cache';

export async function GET() {
    try {
        const d1 = await requireD1();
        const rows = [
            { id: "disha-patani", title: "Disha Patani", subtitle: "for Cosmopolitan, Feb '20", description: "Disha Patani is on the cover of Cosmopolitan India in rings from the Arundhati De-Sheth line currently available exclusively at Le Mill boutique, Mumbai. Each piece is set in 18k gold, with black enamel detailing and colourless diamond solitaires.", image1: "/whatsnewimages/disha1.jpg", image2: "/whatsnewimages/disha2.jpg", link: "https://www.arundhatidesheth.com/pages/disha-patani", sequence: 3 },
            { id: "alia-bhatt", title: "Alia Bhatt", subtitle: "styled in Rings from Arundhati's line at Le Mill for Filmfare 2019", description: "She is wearing multiple rings from the Arundhati De-Sheth line currently available exclusively at Le Mill boutique, Mumbai. Each piece is set in 18k gold, with black and white enamel detailing and colourless diamond solitaires. The pieces are contemporary and extremely easy to wear daily, or for occasions.", image1: "/whatsnewimages/alia1.jpg", image2: "/whatsnewimages/alia2.jpg", link: "https://www.arundhatidesheth.com/pages/alia-bhatt-for-filmfare-glamour-style-awards-2019", sequence: 2 },
            { id: "priyanka-chopra", title: "Priyanka Chopra Wedding Reception", subtitle: "", description: "A last-minute phone call from Bride - Priyanka Chopra's garment designers, led to a 48-hour hunt, identifying jewellery pieces for the ace actor's glamorous Mumbai reception for her Bollywood fraternity. She wore a two-row diamond rivière necklace with two magnificent, yellow cut-cornered Cushion-shaped diamonds, Classic Diamond drop earrings featuring a pair of stellar natural Yellow hexagonal-shaped diamonds and a ring with a fancy yellow 7 carat cushion-cut diamond center.", image1: "/whatsnewimages/IMG-5690.jpg", image2: "/whatsnewimages/PC_Reception_Mumbai.jpg", link: "https://www.arundhatidesheth.com/pages/priyanka-chopra", sequence: 1 }
        ];

        await d1.batch(
            rows.map(r =>
                d1.prepare(
                    `INSERT INTO seen_on_features (id, title, subtitle, description, image1, image2, link, sequence)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(id) DO UPDATE SET title=excluded.title, subtitle=excluded.subtitle, description=excluded.description, image1=excluded.image1, image2=excluded.image2, link=excluded.link, sequence=excluded.sequence`
                ).bind(r.id, r.title, r.subtitle, r.description, r.image1, r.image2, r.link, r.sequence)
            )
        );

        revalidatePath('/admin/blogs');
        revalidatePath('/pages/whats-new');

        return NextResponse.json({ success: true, message: "Successfully seeded D1!" });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message });
    }
}

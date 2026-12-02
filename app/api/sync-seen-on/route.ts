import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getD1 } from "@/lib/d1";

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const d1 = await getD1();
        const res = d1
            ? await d1.prepare("SELECT id, title, sequence FROM seen_on_features ORDER BY sequence ASC").all()
            : { results: [] };
        const data = res.results || [];

        revalidatePath("/pages/whats-new");
        revalidatePath("/pages/seen-on/[id]");
        revalidatePath("/admin/blogs");
        revalidatePath("/");

        return NextResponse.json({
            success: true,
            message: `Synced ${data.length} Seen-On features`,
            features: data
        });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || "Sync failed" }, { status: 500 });
    }
}

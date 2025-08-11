/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(req: Request) {
  try {
    const { package_id, paths } = await req.json();
    if (!package_id || !Array.isArray(paths)) {
      return NextResponse.json({ ok:false, error:'package_id and paths required' }, { status:400 });
    }

    const { data: pkg, error } = await supabaseAdmin
      .from('packages').select('photos').eq('id', package_id).single();
    if (error) return NextResponse.json({ ok:false, error: error.message }, { status:400 });

    const current: string[] = Array.isArray(pkg?.photos) ? (pkg!.photos as any) : [];
    const next = [...current, ...paths];

    const { data: updated, error: uErr } = await supabaseAdmin
      .from('packages').update({ photos: next }).eq('id', package_id).select().single();
    if (uErr) return NextResponse.json({ ok:false, error: uErr.message }, { status:400 });

    return NextResponse.json({ ok:true, package: updated });
  } catch (e:any) {
    return NextResponse.json({ ok:false, error: e.message || 'Unknown error' }, { status:500 });
  }
}

import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const barcode = url.searchParams.get('barcode');
  if (!barcode) return NextResponse.json({ ok:false, error:'barcode required' }, { status:400 });

  const { count, error } = await supabaseAdmin
    .from('packages')
    .select('id', { count: 'exact', head: true })
    .eq('barcode', barcode);

  if (error) return NextResponse.json({ ok:false, error: error.message }, { status:400 });
  return NextResponse.json({ ok:true, count: count ?? 0 });
}

/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import sgMail from '@sendgrid/mail';

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

export async function POST(req: Request) {
  try {
    const data = await req.json();
    const { ref_code, barcode, length_in, width_in, height_in, weight_kg, received_by } = data;

    const { data: client, error: cErr } = await supabaseAdmin
      .from('clients').select('*').eq('ref_code', ref_code).single();
    if (cErr || !client) {
      return NextResponse.json({ ok:false, error:'Client not found' }, { status: 404 });
    }

    const { data: pkg, error: pErr } = await supabaseAdmin
      .from('packages')
      .insert([{
        client_id: client.id,
        barcode,
        length_in: length_in !== undefined ? Number(length_in) : null,
        width_in:  width_in  !== undefined ? Number(width_in)  : null,
        height_in: height_in !== undefined ? Number(height_in) : null,
        weight_kg: weight_kg !== undefined ? Number(weight_kg) : null,
        received_by
      }])
      .select()
      .single();
    if (pErr) return NextResponse.json({ ok:false, error:pErr.message }, { status: 400 });

    if (client.email && process.env.SENDGRID_API_KEY && process.env.EMAIL_FROM) {
      try {
        await sgMail.send({
          to: client.email,
          from: process.env.EMAIL_FROM!,
          subject: `US4Less: Package received (${barcode || 'no barcode'})`,
          text: `Hello ${client.name || ''},
We received a package for you.
Size (in): ${length_in}x${width_in}x${height_in}
Weight (kg): ${weight_kg}
Chargeable (kg): ${pkg.chargeable_weight_kg}
Ref Code: ${ref_code}
— US4Less`
        });
      } catch (e) {
        console.warn('SendGrid send failed (continuing):', (e as any)?.message || e);
      }
    }

    return NextResponse.json({ ok:true, package: pkg });
  } catch (e:any) {
    console.error('receive API error:', e);
    return NextResponse.json({ ok:false, error: e.message || 'Unknown error' }, { status: 500 });
  }
}

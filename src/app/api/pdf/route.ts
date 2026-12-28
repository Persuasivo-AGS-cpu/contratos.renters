import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { tokenCutoff, tokenFreshFilter } from '@/lib/token';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { getAppUrl } from '@/lib/appUrl';

export const maxDuration = 60;

// Ruta local de Chrome para desarrollo — @sparticuz/chromium solo trae el
// binario de Linux que usa Vercel.
const LOCAL_CHROME =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');

  if (!token) {
    return NextResponse.json({ error: 'Token requerido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('contratos')
    .select('folio')
    .eq('pdf_token', token)
    .eq('status', 'paid')
    .or(tokenFreshFilter(tokenCutoff()))
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Acceso denegado o contrato no encontrado' }, { status: 403 });
  }

  const appUrl = getAppUrl();

  let browser;
  try {
    browser = await puppeteer.launch(
      process.env.VERCEL
        ? {
            args: chromium.args,
            executablePath: await chromium.executablePath(),
            headless: true,
          }
        : { executablePath: LOCAL_CHROME, headless: true, args: process.env.CHROME_PATH ? ['--no-sandbox'] : [] }
    );

    const page = await browser.newPage();
    // pdf=1: ImprimirClient no dispara window.print() automático
    await page.goto(`${appUrl}/imprimir?token=${token}&pdf=1`, {
      waitUntil: 'networkidle0',
      timeout: 30000,
    });
    await page.evaluate(() => document.fonts.ready);

    // Antes de entregar, comprobar que la página es ESTE contrato. Si /imprimir redirige o
    // falla, aquí se convertía en PDF la página de error y el cliente la recibía como contrato.
    const printedFolio = await page.$eval('#print-area', (el) => el.getAttribute('data-folio')).catch(() => null);
    if (printedFolio !== data.folio) {
      throw new Error(`La página de impresión no corresponde al folio ${data.folio}`);
    }

    const pdf = await page.pdf({
      format: 'letter',
      printBackground: true,
      margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
    });

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="contrato-${data.folio}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('[pdf]', err);
    // Fallback: la página de impresión en el navegador sigue funcionando
    return NextResponse.redirect(`${appUrl}/imprimir?token=${token}`);
  } finally {
    await browser?.close().catch(() => {});
  }
}

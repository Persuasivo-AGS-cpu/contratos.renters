import { createElement } from 'react';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { supabaseAdmin } from '@/lib/supabase';
import { tokenCutoff, tokenFreshFilter } from '@/lib/token';
import { getStateTemplate } from '@/components/generator/templates/getStateTemplate';
import { withDefaults } from '@/lib/contract';
import ImprimirClient from './ImprimirClient';

// El token viaja en la URL: la página no se indexa ni se cachea.
export const metadata: Metadata = { robots: { index: false, follow: false } };

interface PageProps {
  searchParams: Promise<{ token?: string; folio?: string; pdf?: string }>;
}

export default async function ImprimirPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const token = params.token;
  const pdfMode = params.pdf === '1';

  if (!token) {
    redirect('/contrato');
  }

  const { data, error } = await supabaseAdmin
    .from('contratos')
    .select('id, folio, status, contract_data')
    .eq('pdf_token', token)
    .eq('status', 'paid')
    .or(tokenFreshFilter(tokenCutoff()))
    .single();

  if (error || !data) {
    redirect('/reenviar-enlace?motivo=acceso');
  }

  const contract = withDefaults(data.contract_data);
  const template = getStateTemplate(contract.state, contract.template_version);
  if (!template) {
    // Mejor un error visible que un contrato con el texto de otro estado.
    throw new Error(`Sin plantilla para folio=${data.folio} estado=${contract.state} versión=${contract.template_version}`);
  }

  return (
    <ImprimirClient folio={data.folio} pdfMode={pdfMode}>
      {createElement(template, { contract })}
    </ImprimirClient>
  );
}

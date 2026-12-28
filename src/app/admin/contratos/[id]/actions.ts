'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { isAdminAuthorized } from '@/lib/adminAuth';
import { sanitizeContract } from '@/lib/contract';
import { contractIssues } from '@/lib/contractValidation';

function num(fd: FormData, key: string): number {
  const v = Number(fd.get(key));
  return Number.isFinite(v) ? v : 0;
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

export async function updateContract(id: string, formData: FormData) {
  const hdrs = await headers();
  if (!isAdminAuthorized(hdrs.get('authorization'))) {
    throw new Error('No autorizado');
  }

  const { data: row, error: fetchError } = await supabaseAdmin
    .from('contratos')
    .select('folio, status, contract_data')
    .eq('id', id)
    .single();

  if (fetchError || !row) {
    throw new Error('Contrato no encontrado');
  }

  const cd = row.contract_data ?? {};
  const landlordInePending = formData.get('landlord_id_number_pending') === 'on';
  const tenantInePending = formData.get('tenant_id_number_pending') === 'on';
  const bankDetailsPending = formData.get('bank_details_pending') === 'on';

  const landlord = {
    ...cd.landlord,
    name: str(formData, 'landlord_name'),
    id_number: landlordInePending ? '' : str(formData, 'landlord_id_number'),
    id_number_pending: landlordInePending,
    email: str(formData, 'landlord_email'),
    phone: str(formData, 'landlord_phone'),
    address: str(formData, 'landlord_address'),
  };
  const tenant = {
    ...cd.tenant,
    name: str(formData, 'tenant_name'),
    id_number: tenantInePending ? '' : str(formData, 'tenant_id_number'),
    id_number_pending: tenantInePending,
    email: str(formData, 'tenant_email'),
    phone: str(formData, 'tenant_phone'),
    address: str(formData, 'tenant_address'),
    // Contrato vendido sin inquilino: al capturar su nombre deja de estar pendiente.
    pending: !!cd.tenant?.pending && !str(formData, 'tenant_name'),
  };
  const address = {
    ...cd.property?.address,
    street: str(formData, 'street'),
    ext_num: str(formData, 'ext_num'),
    int_num: str(formData, 'int_num'),
    neighborhood: str(formData, 'neighborhood'),
    municipality: str(formData, 'municipality'),
    zip_code: str(formData, 'zip_code'),
    state: str(formData, 'address_state'),
  };
  const terms = {
    ...cd.terms,
    monthly_rent: num(formData, 'monthly_rent'),
    deposit_amount: num(formData, 'deposit_amount'),
    lease_duration_months: num(formData, 'lease_duration_months'),
    lease_start_date: str(formData, 'lease_start_date'),
    payment_day: num(formData, 'payment_day'),
    late_penalty_percent: num(formData, 'late_penalty_percent'),
    early_termination_penalty_months: num(formData, 'early_termination_penalty_months'),
    bank_name: bankDetailsPending ? '' : str(formData, 'bank_name'),
    bank_account: bankDetailsPending ? '' : str(formData, 'bank_account'),
    bank_clabe: bankDetailsPending ? '' : str(formData, 'bank_clabe'),
    bank_details_pending: bankDetailsPending,
  };
  const guarantor = {
    ...cd.guarantor,
    includes: formData.get('guarantor_includes') === 'on',
    name: str(formData, 'guarantor_name'),
    id_number: str(formData, 'guarantor_id_number'),
    address: str(formData, 'guarantor_address'),
    phone: str(formData, 'guarantor_phone'),
    email: str(formData, 'guarantor_email'),
  };

  const contract_data = {
    ...cd,
    landlord,
    tenant,
    property: { ...cd.property, address },
    terms,
    guarantor,
    additional_clauses: str(formData, 'additional_clauses'),
  };

  // El panel también valida: antes, dejar la renta vacía guardaba 0 y el PDF salía "$0".
  const issues = contractIssues(sanitizeContract(contract_data));
  if (issues.length > 0) {
    redirect(`/admin/contratos/${id}?error=${encodeURIComponent(issues.map((i) => i.message).join(' '))}`);
  }

  // Guarda la versión que se va a reemplazar (migración 010). Si la tabla aún no existe se
  // registra y se sigue: la corrección del cliente no debe depender de una migración pendiente.
  if (row.status === 'paid') {
    const { error: historyError } = await supabaseAdmin
      .from('contrato_versiones')
      .insert({ contrato_id: id, contract_data: row.contract_data, motivo: 'correccion_admin' });
    if (historyError) console.error(`[admin/contratos] sin historial folio=${row.folio}:`, historyError.message);
  }

  // contract_data manda (el PDF se genera de aquí); las columnas planas se
  // sincronizan para que las tablas del admin no queden desfasadas.
  const { error: updateError } = await supabaseAdmin
    .from('contratos')
    .update({
      contract_data,
      arrendador_nombre: landlord.name || null,
      arrendador_email: landlord.email || null,
      inquilino_nombre: tenant.name || null,
      inquilino_email: tenant.email || null,
      monto_renta: terms.monthly_rent || null,
      deposito: terms.deposit_amount || null,
      duracion_meses: terms.lease_duration_months || null,
    })
    .eq('id', id);

  if (updateError) {
    console.error('[admin/contratos] update error:', updateError);
    throw new Error('Error al guardar');
  }

  revalidatePath('/admin/contratos');
  redirect(`/admin/contratos/${id}?saved=1`);
}

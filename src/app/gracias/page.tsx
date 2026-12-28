import { redirect } from "next/navigation";

// Página sin enlaces que afirmaba haber enviado un contrato sin comprobar nada y prometía
// "total validez legal". Quien la tenga guardada llega a donde sí puede recuperar el suyo.
export default function GraciasPage() {
  redirect("/reenviar-enlace");
}

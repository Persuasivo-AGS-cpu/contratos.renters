# Entorno sintético para compilar y probar en local. Ninguna clave es real.
export MOCK_PORT=${MOCK_PORT:-54399}
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$MOCK_PORT NEXT_PUBLIC_SUPABASE_ANON_KEY=anon-de-prueba SUPABASE_SERVICE_ROLE_KEY=service-de-prueba
export STRIPE_SECRET_KEY=sk_test_sintetica STRIPE_WEBHOOK_SECRET=whsec_sintetico RESEND_API_KEY=re_sintetica
export NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL:-http://localhost:3100} ADMIN_USER=admin ADMIN_PASSWORD='clave:de:prueba' CRON_SECRET=cron-de-prueba
export NEXT_TELEMETRY_DISABLED=1
export CHROME_PATH=${CHROME_PATH:-/opt/pw-browsers/chromium}

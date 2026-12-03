import { test, expect } from '@playwright/test'

test('cashier creates a charge and explicitly records a verified payment', async ({ page }) => {
  let created = false; let paid = false; let writes = 0
  const patient = { id: 41, nombres: 'Paciente', apellidos: 'Prueba', numeroDocumento: '87654321' }
  const charge = () => ({ id: 4, concepto: 'Consulta de prueba', montoCentimos: 15050, estado: paid ? 'pagado' : 'pendiente', paciente: patient })
  await page.route('**/api/auth/login', route => route.fulfill({ json: { accessToken: 'cashier-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 9, rol: 'cajero' } }))
  await page.route('**/api/billing/patients?*', route => route.fulfill({ json: [patient] }))
  await page.route('**/api/billing/charges?*', route => route.fulfill({ json: { cobros: created ? [charge()] : [], hayMas: false } }))
  await page.route('**/api/billing/charges', route => { expect(route.request().postDataJSON()).toEqual({ pacienteId: 41, concepto: 'Consulta de prueba', montoCentimos: 15050 }); created = true; return route.fulfill({ status: 201, json: charge() }) })
  await page.route('**/api/billing/charges/4/settle', route => { writes++; expect(route.request().postDataJSON()).toEqual({ metodoPago: 'yape', referencia: 'OPERACION-PRUEBA' }); paid = true; return route.fulfill({ json: charge() }) })
  await page.goto('/'); await page.getByLabel('Usuario', { exact: true }).fill('demo.caja'); await page.getByLabel('Contraseña', { exact: true }).fill('fictitious-password'); await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Pagos de pacientes' })).toBeVisible()
  await page.getByLabel('DNI del paciente').fill('87654321'); await page.getByRole('button', { name: 'Buscar paciente' }).click()
  await page.getByLabel('Concepto del cobro').fill('Consulta de prueba'); await page.getByLabel('Importe en soles').fill('150.50'); await page.getByRole('button', { name: 'Registrar cobro pendiente' }).click()
  await page.getByRole('button', { name: 'Registrar pago recibido' }).click()
  await page.getByLabel('Método de pago').selectOption('yape')
  await expect(page.getByRole('button', { name: 'Confirmar pago recibido' })).toBeDisabled()
  await page.getByLabel('Referencia de la operación', { exact: true }).fill('OPERACION-PRUEBA'); expect(writes).toBe(0)
  await page.getByRole('button', { name: 'Confirmar pago recibido' }).click()
  await expect(page.getByText('Pago registrado correctamente.')).toBeVisible(); expect(writes).toBe(1)
  await expect(page.getByRole('button', { name: 'Registrar pago recibido' })).toHaveCount(0)
})

for (const soat of [false, true]) test(`cashier shows convenio and ${soat ? 'covered message' : 'generates copago charge'}`, async ({ page }) => {
  let generated = false
  const cita = { id: 77, inicio: '2026-11-11T15:00:00Z', especialidad: 'Cardiología', medico: { nombres: 'Ana', apellidos: 'Ruiz' }, precioCentimos: 10000, copagoCentimos: soat ? 0 : 2000 }
  const row = () => ({ id: 41, nombres: 'Paciente', apellidos: 'Prueba', numeroDocumento: '87654321', convenio: { id: 2, nombre: soat ? 'SOAT' : 'EPS Demo', tipo: soat ? 'soat' : 'eps', coberturaPct: soat ? 100 : 80 }, citasPorCobrar: generated ? [] : [cita] })
  const charge = { id: 9, concepto: 'Consulta Cardiología', montoCentimos: 2000, precioCentimos: 10000, convenio: { nombre: 'EPS Demo' }, estado: 'pendiente', paciente: row() }
  await page.route('**/api/auth/login', route => route.fulfill({ json: { accessToken: 'cashier-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 9, rol: 'cajero' } }))
  await page.route('**/api/billing/patients?*', route => route.fulfill({ json: [row()] }))
  await page.route('**/api/billing/charges?*', route => route.fulfill({ json: { cobros: generated ? [charge] : [], hayMas: false } }))
  await page.route('**/api/billing/charges', route => { expect(route.request().postDataJSON()).toEqual({ citaId: 77 }); generated = true; return route.fulfill({ status: 201, json: charge }) })
  await page.goto('/'); await page.getByLabel('Usuario', { exact: true }).fill('demo.caja'); await page.getByLabel('Contraseña', { exact: true }).fill('fictitious-password'); await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByLabel('DNI del paciente').fill('87654321'); await page.getByRole('button', { name: 'Buscar paciente' }).click()
  await expect(page.getByText(soat ? 'Convenio: SOAT (soat) · Cobertura 100%' : 'Convenio: EPS Demo (eps) · Cobertura 80%')).toBeVisible()
  await expect(page.getByText('Cardiología')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Otro cobro (manual)' })).toBeVisible()
  if (soat) {
    await expect(page.getByText('Cubierto al 100% por el convenio; sin cobro al paciente')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Generar cobro (copago)' })).toHaveCount(0)
    return
  }
  await page.getByRole('button', { name: 'Generar cobro (copago)' }).click()
  await expect(page.getByText('Cobro pendiente generado.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Generar cobro (copago)' })).toHaveCount(0)
  await expect(page.getByText(/EPS Demo · Precio/)).toBeVisible()
})

import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

const paciente = { id: 3, tipoDocumento: 'DNI', numeroDocumento: '87654321', nombres: 'Paciente', apellidos: 'Prueba' }
const items = [{ estudio: { id: 1, nombre: 'Hemograma completo', tipo: 'laboratorio' } }, { estudio: { id: 11, nombre: 'Radiografía de tórax', tipo: 'imagenes' } }]
async function login(page: Page, username: string) {
  await page.goto('/'); await page.getByLabel('Usuario', { exact: true }).fill(username); await page.getByLabel('Contraseña', { exact: true }).fill('fictitious-password'); await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

test('doctor requests studies from a registered consultation', async ({ page }) => {
  let writes = 0
  await page.route('**/api/auth/login', r => r.fulfill({ json: { accessToken: 'medical-token' } }))
  await page.route('**/api/auth/me', r => r.fulfill({ json: { id: 7, rol: 'medico' } }))
  await page.route('**/api/agenda/medical-queue?*', r => r.fulfill({ json: { fecha: '2026-12-03', pacientes: [], hayMas: false } }))
  await page.route('**/api/consultations', r => r.fulfill({ json: [{ id: 30, fechaHora: '2026-12-03T13:00:00Z', motivo: 'Control ficticio', estado: 'activo', motivoAnulacion: null, paciente }] }))
  await page.route('**/api/consultations/lab-catalog', r => r.fulfill({ json: items.map(i => i.estudio) }))
  await page.route('**/api/consultations/30/lab-orders', r => { writes++; expect(r.request().postDataJSON()).toEqual({ estudios: [1, 11], indicaciones: 'Ayuno de 8 horas' }); return r.fulfill({ status: 201, json: { id: 5, estado: 'pendiente', items, resultado: null } }) })
  await login(page, 'demo.medico')
  await page.getByRole('button', { name: 'Consultas registradas', exact: true }).click()
  await page.getByRole('button', { name: 'Solicitar estudios' }).click()
  await expect(page.getByRole('button', { name: 'Enviar orden' })).toBeDisabled()
  await page.getByLabel('Hemograma completo').check()
  await page.getByLabel('Radiografía de tórax').check()
  await page.getByLabel('Indicaciones para el laboratorio (opcional)').fill('Ayuno de 8 horas')
  await page.getByRole('button', { name: 'Enviar orden' }).click()
  await expect(page.getByText('Orden #5 enviada al laboratorio con estado pendiente.')).toBeVisible()
  expect(writes).toBe(1)
})

test('laboratory registers a result and the order leaves the pending tray', async ({ page }) => {
  let completed = false; let writes = 0
  const order = () => ({ id: 5, estado: completed ? 'completada' : 'pendiente', solicitadaEn: '2026-12-03T13:05:00Z', indicaciones: 'Ayuno de 8 horas', items, resultado: completed ? { texto: 'Hemoglobina: 14 g/dL', registradoEn: '2026-12-03T15:00:00Z' } : null, solicitante: { nombres: 'Medico', apellidos: 'Ficticio' }, paciente })
  await page.route('**/api/auth/login', r => r.fulfill({ json: { accessToken: 'lab-token' } }))
  await page.route('**/api/auth/me', r => r.fulfill({ json: { id: 9, rol: 'laboratorio' } }))
  await page.route('**/api/laboratory/orders?*', r => {
    const estado = new URL(r.request().url()).searchParams.get('estado')
    return r.fulfill({ json: { ordenes: (estado === 'completada') === completed ? [order()] : [], pagina: 1, hayMas: false } })
  })
  await page.route('**/api/laboratory/orders/5/results', r => { writes++; expect(r.request().postDataJSON()).toEqual({ texto: 'Hemoglobina: 14 g/dL' }); completed = true; return r.fulfill({ status: 201, json: order() }) })
  await login(page, 'demo.laboratorio')
  await expect(page.getByText('Laboratorio', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bandeja de laboratorio' })).toBeVisible()
  await expect(page.locator('td[data-label="Estudios"]')).toContainText('Hemograma completo, Radiografía de tórax')
  await page.getByRole('button', { name: 'Registrar resultado' }).click()
  await expect(page.getByRole('button', { name: 'Guardar resultado' })).toBeDisabled()
  await page.getByLabel('Resultado (valores y referencias)').fill('Hemoglobina: 14 g/dL')
  await page.getByRole('button', { name: 'Guardar resultado' }).click()
  await expect(page.getByText('Resultado de la orden #5 registrado. La orden está completada.')).toBeVisible()
  await expect(page.getByText('No hay órdenes pendientes.')).toBeVisible()
  await page.getByLabel('Estado').selectOption('completada')
  await expect(page.locator('td[data-label="Resultado"]')).toContainText('Hemoglobina: 14 g/dL')
  expect(writes).toBe(1)
})

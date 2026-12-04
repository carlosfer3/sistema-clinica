import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

test.use({ timezoneId: 'Asia/Tokyo' })
const appointment = {
  id: 37, inicio: '2026-11-13T01:00:00Z', fin: '2026-11-13T01:30:00Z', estado: 'confirmada', modalidad: 'presencial',
  llegadaEn: null, preparacionCompletadaEn: null, especialidad: 'Cardiología',
  paciente: { id: 3, nombres: 'Ana', apellidos: 'Prueba', tipoDocumento: 'DNI', numeroDocumento: '87654321' },
}
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-12T15:00:00Z'))
  await page.route('**/api/auth/login', route => route.fulfill({ json: { accessToken: 'medical-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 7, rol: 'medico' } }))
  await page.route('**/api/agenda/medical-queue?*', route => route.fulfill({ json: { fecha: '2026-11-12', pacientes: [], hayMas: false } }))
  await page.route('**/api/agenda/medical-calendar?*', route => {
    const params = new URL(route.request().url()).searchParams
    expect(params.has('medicoId')).toBe(false)
    const included = params.get('desde')! <= '2026-11-12' && params.get('hasta')! > '2026-11-12'
    return route.fulfill({ json: { citas: included ? [appointment] : [], zonaHoraria: 'America/Lima' } })
  })
  await page.goto('/')
  await page.getByLabel('Usuario', { exact: true }).fill('demo.medico')
  await page.getByLabel('Contraseña', { exact: true }).fill('fictitious-password')
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await page.getByRole('button', { name: 'Mi agenda', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Mi agenda', exact: true })).toBeVisible()
}

test('shows Lima dates, navigates months and opens appointment details', async ({ page }) => {
  await setup(page)
  await expect(page.getByText('1 cita en el período visible.', { exact: true })).toBeVisible()
  const event = page.locator('.fc-event').filter({ hasText: 'Ana Prueba' })
  await expect(event).toHaveCount(1)
  await event.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Detalle de la cita #37' })).toBeVisible()
  await expect(dialog.getByText(/jueves, 12 de noviembre de 2026/)).toBeVisible()
  await expect(dialog.getByText(/20:30 \(Lima\)/)).toBeVisible()
  await expect(dialog.getByText('Pendiente de llegada', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar detalle de cita' }).click()
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await expect(page.locator('.fc-list-event-time')).toContainText('20:00')
  await page.locator('.fc-next-button').click()
  await expect(page.getByText('No tienes citas programadas en este período.', { exact: true })).toBeVisible()
  await page.getByLabel('Ir a fecha').fill('2026-11-12')
  await expect(page.locator('.fc-list-event-time')).toContainText('20:00')
  await page.getByRole('button', { name: 'Semana', exact: true }).click()
  await expect(page.locator('.fc-timeGridWeek-view')).toBeVisible()
  await page.getByRole('button', { name: 'Día', exact: true }).click()
  await expect(page.locator('.fc-timeGridDay-view')).toBeVisible()
  await page.screenshot({ path: 'test-results/medical-calendar-day.png', fullPage: true })
})

test('refreshes changed appointments and allows retry after a loading failure', async ({ page }) => {
  await setup(page)
  await expect(page.locator('.fc-event')).toHaveCount(1)
  await page.route('**/api/agenda/medical-calendar?*', route => route.fulfill({ status: 500, json: {} }))
  await page.getByRole('button', { name: 'Actualizar citas', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No pudimos cargar tu agenda')
  await expect(page.locator('.fc-event')).toHaveCount(0)
  await page.route('**/api/agenda/medical-calendar?*', route => route.fulfill({ json: { citas: [] } }))
  await page.getByRole('button', { name: 'Actualizar citas', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('0 citas en el período visible.', { exact: true })).toBeVisible()
})

test('starts with an accessible list on mobile without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup(page)
  await expect(page.locator('.fc-listMonth-view')).toBeVisible()
  await expect(page.locator('.fc-list-event-time')).toContainText('20:00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'test-results/medical-calendar-mobile.png', fullPage: true })
})

import { test, expect } from '@playwright/test'

test('management filters indicators by specialty', async ({ page }) => {
  const row = (id: number, nombre: string, citas: number) => ({ id, nombre, citas, atendidas: 2, noAsistio: 1, inasistenciaPct: 33.3, ocupacionPct: 25, esperaPromedioMin: 15 })
  const queries: string[] = []
  await page.route('**/api/auth/login', route => route.fulfill({ json: { accessToken: 'management-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 12, rol: 'gerencia' } }))
  await page.route('**/api/reports/specialties', route => route.fulfill({ json: [{ id: 1, nombre: 'Cardiología ficticia' }, { id: 2, nombre: 'Pediatría ficticia' }] }))
  await page.route('**/api/reports/indicators?*', route => {
    const url = new URL(route.request().url()); queries.push(url.searchParams.get('especialidadId') ?? '')
    const filtered = url.searchParams.get('especialidadId') === '1'
    const rows = filtered ? [row(1, 'Cardiología ficticia', 3)] : [row(1, 'Cardiología ficticia', 3), row(2, 'Pediatría ficticia', 5)]
    return route.fulfill({ json: { desde: '2026-11-02', hasta: '2026-11-08', zonaHoraria: 'America/Lima', especialidades: rows, total: { ...rows[0], citas: filtered ? 3 : 8, esperaPromedioMin: null } } })
  })
  await page.goto('/'); await page.getByLabel('Usuario', { exact: true }).fill('demo.gerencia'); await page.getByLabel('Contraseña', { exact: true }).fill('fictitious-password'); await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Indicadores de gestión' })).toBeVisible()
  await expect(page.locator('.badge', { hasText: 'Gerencia' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Pediatría ficticia' })).toBeVisible()
  await expect(page.getByText('Sin datos').first()).toBeVisible()
  await page.getByLabel('Especialidad').selectOption('1')
  await expect(page.getByRole('cell', { name: 'Pediatría ficticia' })).toHaveCount(0)
  await expect(page.locator('.report-tiles .card', { hasText: 'Citas no canceladas' }).locator('strong')).toHaveText('3')
  expect(queries).toContain('1')
})

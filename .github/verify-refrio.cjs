const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  const user = {
    id: 1, username: 'demo.owner', email: 'demo@example.org',
    firstName: 'Demo', lastName: 'Refrio', role: 'Supervisor',
    subscriptionPlan: 'Basico', sede: 'Lima',
  };
  const shipment = {
    id: 'ENV-DEMO', product: 'Fresas', route: 'Lima → Callao', temperature: '4°C',
    eta: '2027-01-01T18:00:00Z', status: 'In Transit',
    driver: 'Conductor demo', vehicle: 'ABC-123', clientName: 'Tienda demo',
    recipientId: '2', allocations: [], timeline: [],
  };
  const database = {
    inventory: [], 'bodeguero-inventory': [], batches: [], shipments: [shipment],
    clients: [], incidents: [], losses: [], telemetry: [], events: [], suppliers: [], alerts: [],
  };
  let registration;
  let savedLocation;
  let planSelection;

  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = {};
    if (url.pathname === '/api/users' && request.method() === 'POST') {
      registration = request.postDataJSON();
      body = { id: 1, username: registration.username, message: 'ok' };
    } else if (url.pathname === '/api/session' && request.method() === 'GET') {
      body = user;
    } else if (url.pathname === '/api/operations' && request.method() === 'GET') {
      body = database;
    } else if (url.pathname.endsWith('/demo-plan') && request.method() === 'POST') {
      planSelection = request.postDataJSON();
      user.subscriptionPlan = planSelection.plan;
      body = { plan: user.subscriptionPlan, mode: 'SIMULATED' };
    } else if (url.pathname.endsWith('/location') && request.method() === 'POST') {
      savedLocation = request.postDataJSON();
      shipment.location = { ...savedLocation, source: 'MANUAL', updatedAt: '2026-11-30T20:00:00Z' };
      body = shipment.location;
    } else {
      body = {};
    }
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const base = 'http://127.0.0.1:4173/refrio-frontend/';
  await page.goto(base + '#/sign-up', { waitUntil: 'networkidle' });
  await page.waitForSelector('#signup-role');
  assert.equal(await page.locator('#signup-plan').count(), 0, 'Plan is absent from registration');
  await page.selectOption('#signup-role', 'Supervisor');
  await page.waitForSelector('#signup-invitation');
  await page.selectOption('#signup-role', 'Operario');
  assert.equal(await page.locator('#signup-invitation').isVisible(), true);
  await page.selectOption('#signup-role', 'Minorista');
  assert.equal(await page.locator('#signup-invitation').count(), 0);
  await page.fill('#signup-firstname', 'Demo');
  await page.fill('#signup-lastname', 'Refrio');
  await page.fill('#signup-username', 'demo.user');
  await page.fill('#signup-email', 'demo@example.org');
  await page.fill('#signup-password', 'short');
  assert.equal(await page.locator('#btn-sign-up').isDisabled(), true);
  await page.fill('#signup-password', 'demo-password-123');
  await page.fill('#signup-sede', 'Lima');
  await page.selectOption('#signup-role', 'Supervisor');
  await page.fill('#signup-invitation', 'demo-code');
  await page.click('#btn-sign-up');
  await page.waitForURL('**/#/sign-in');
  assert.equal(registration.role, 'Supervisor');
  assert.equal(registration.invitationCode, 'demo-code');
  assert.equal('subscriptionPlan' in registration, false);
  await page.screenshot({ path: 'refrio-sign-in.png', fullPage: true });
  console.log('Registration form and role-specific invitation passed');

  await page.evaluate(() => localStorage.setItem('refrio_token', 'demo-token'));
  await page.goto(base + '#/shipments/ENV-DEMO', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.tracking-map.leaflet-container', { timeout: 45000 });
  await page.fill('.tracking-editor input[type="text"]', 'Santa Anita, Lima');
  await page.locator('.tracking-coordinates input').nth(0).fill('-12.04318');
  await page.locator('.tracking-coordinates input').nth(1).fill('-76.97104');
  await page.getByRole('button', { name: 'Ubicar coordenadas' }).click();
  await page.getByText('Vista previa sin guardar').waitFor();
  await page.getByRole('button', { name: 'Guardar ubicación simulada' }).click();
  await page.getByText('Ubicación registrada', { exact: true }).waitFor();
  assert.equal(savedLocation.label, 'Santa Anita, Lima');
  assert.equal(savedLocation.latitude, -12.04318);
  assert.equal(savedLocation.longitude, -76.97104);
  const google = await page.getByRole('link', { name: 'Ver ubicación en Google Maps' }).getAttribute('href');
  assert.match(google, /^https:\/\/www\.google\.com\/maps\/search\//);
  await page.screenshot({ path: 'refrio-mapa.png', fullPage: true });
  await page.locator('.tracking-map').screenshot({ path: 'refrio-detalle-mapa.png' });
  console.log('Manual map marker and Google Maps link passed');

  await page.goto(base + '#/plans', { waitUntil: 'domcontentloaded' });
  await page.getByText('Planes para tu operación').waitFor();
  const professional = page.locator('.plan-card').filter({ hasText: 'Profesional' });
  assert.match(await professional.innerText(), /129/);
  await professional.getByRole('button', { name: 'Elegir plan de demostración' }).click();
  await page.getByText('Plan de demostración actualizado.', { exact: false }).waitFor();
  assert.equal(planSelection.plan, 'Profesional');
  await page.waitForFunction(() => document.querySelector('.current-plan strong')?.textContent?.trim() === 'Profesional');
  const basic = page.locator('.plan-card').filter({ hasText: 'Básico' });
  await basic.getByRole('button', { name: 'Elegir plan de demostración' }).click();
  await page.waitForFunction(() => document.querySelector('.current-plan strong')?.textContent?.trim() === 'Basico');
  assert.equal(planSelection.plan, 'Basico');
  await page.screenshot({ path: 'refrio-planes.png', fullPage: true });
  console.log('Plan comparison and simulated plan changes passed');

  assert.deepEqual(errors, [], 'No uncaught frontend errors');
  await browser.close();
}

main().catch(error => { console.error(error); process.exit(1); });

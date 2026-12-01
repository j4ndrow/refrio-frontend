import assert from 'node:assert/strict';
import { eligible, planFefo, nextStatus, validateReceipt, statusLabels } from '../src/app/operations/domain/operations.rules.ts';

const batch = { id: 'B1', productId: 'P1', quantity: 8, expirationDate: '2099-12-31', receptionDate: '2026-01-01', supplier: 'Demo', location: 'Lima', status: 'Disponible', audience: 'Supervisor' };
assert.equal(eligible(batch, '2026-01-01'), true);
assert.equal(eligible({ ...batch, status: 'Inmovilizado' }, '2026-01-01'), false);
assert.equal(eligible({ ...batch, expirationDate: '2026-01-01' }, '2026-01-01'), false);
assert.deepEqual(planFefo([batch, { ...batch, id: 'B2', expirationDate: '2099-12-01' }], 'P1', 10, '2026-01-01'), [{ batchId: 'B2', productId: 'P1', quantity: 8 }, { batchId: 'B1', productId: 'P1', quantity: 2 }]);
assert.throws(() => planFefo([{ ...batch, status: 'Inmovilizado' }], 'P1', 1, '2026-01-01'));
assert.equal(nextStatus('Preparing'), 'In Transit');
assert.equal(nextStatus('Cancelled'), null);
assert.ok(statusLabels.Cancelled);
const allocation = [{ batchId: 'B1', productId: 'P1', quantity: 3 }];
const shipment = { status: 'Awaiting Receipt', allocations: allocation };
assert.doesNotThrow(() => validateReceipt(shipment, allocation, 'accepted', ''));
assert.throws(() => validateReceipt({ ...shipment, status: 'Cancelled' }, allocation, 'accepted', ''));
assert.throws(() => validateReceipt(shipment, [{ ...allocation[0], quantity: 2 }], 'accepted', ''));
assert.throws(() => validateReceipt(shipment, [{ ...allocation[0], quantity: 2 }], 'observed', ''));
console.log('Operational rules passed: FEFO, hold, expiry, cancelled shipments and receipt.');

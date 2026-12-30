import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization (untested paths)', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('GET /api/rooms without date omits bookedSlots; with date excludes cancelled and sorts ascending', async () => {
    const plain = await server.api('/api/rooms');
    assert.equal(plain.status, 200);
    assert.deepEqual(
      plain.body.map((r) => r.id),
      [1, 2, 3],
    );
    for (const room of plain.body) {
      assert.equal('bookedSlots' in room, false);
    }

    const date = '2032-04-10';
    // Insert out of chronological order plus one that will be cancelled
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Chiều',
        date,
        startTime: '15:00',
        endTime: '16:00',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Hà',
        title: 'Sáng',
        date,
        startTime: '08:30',
        endTime: '09:30',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Sẽ hủy',
        date,
        startTime: '11:00',
        endTime: '12:00',
      }),
    });

    const list = (await server.api('/api/bookings')).body;
    const toCancel = list.find((b) => b.date === date && b.title === 'Sẽ hủy');
    assert.ok(toCancel);
    assert.equal(
      (await server.api(`/api/bookings/${toCancel.id}/cancel`, {method: 'PATCH'})).status,
      200,
    );

    const withDate = await server.api(`/api/rooms?date=${date}`);
    assert.equal(withDate.status, 200);
    const room1 = withDate.body.find((r) => r.id === 1);
    const room2 = withDate.body.find((r) => r.id === 2);
    assert.deepEqual(room1.bookedSlots, [
      {startTime: '08:30', endTime: '09:30'},
      {startTime: '15:00', endTime: '16:00'},
    ]);
    assert.deepEqual(room2.bookedSlots, []);
  });

  it('GET /api/bookings without owner returns all owners sorted; unknown owner returns empty array', async () => {
    const allRes = await server.api('/api/bookings');
    assert.equal(allRes.status, 200);
    const owners = new Set(allRes.body.map((b) => b.owner));
    assert.ok(owners.has('Nam'));
    assert.ok(owners.has('Hà'));

    // Check seeded row fields and ordering (date ASC, startTime ASC, id ASC)
    const first = allRes.body[0];
    assert.equal(first.date, '2027-03-15');
    assert.equal(first.startTime, '09:00');
    assert.equal(first.roomName, 'Phòng Sen');
    assert.equal(first.seriesId, null);

    for (let i = 1; i < allRes.body.length; i += 1) {
      const prev = allRes.body[i - 1];
      const curr = allRes.body[i];
      const keyPrev = `${prev.date}|${prev.startTime}|${String(prev.id).padStart(10, '0')}`;
      const keyCurr = `${curr.date}|${curr.startTime}|${String(curr.id).padStart(10, '0')}`;
      assert.ok(keyPrev <= keyCurr);
    }

    const emptyRes = await server.api('/api/bookings?owner=KhongTonTai');
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body, []);
  });

  it('POST /api/bookings rejects weekly series with 409 when all weeks conflict (even with skipConflicts)', async () => {
    for (const date of ['2032-05-03', '2032-05-10']) {
      const r = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 2,
          owner: 'Hà',
          title: 'Lịch chặn',
          date,
          startTime: '10:00',
          endTime: '11:00',
        }),
      });
      assert.equal(r.status, 201);
    }

    for (const skipConflicts of [false, true]) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 2,
          owner: 'Nam',
          title: 'Trùng hết',
          date: '2032-05-03',
          startTime: '10:00',
          endTime: '11:00',
          repeatWeekly: true,
          weeks: 2,
          skipConflicts,
        }),
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
    }
  });

  it('POST /api/bookings rejects weekly weeks outside 2..12 or non-integer with 400', async () => {
    for (const weeks of [13, 2.5, '3', null]) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Lặp sai',
          date: '2032-06-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks,
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
    }
  });

  it('POST cancel with empty body works, re-cancelling is idempotent, and following on single booking cancels it', async () => {
    const date = '2032-07-05';
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Hủy qua POST',
        date,
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Following trên lịch lẻ',
        date,
        startTime: '11:00',
        endTime: '12:00',
      }),
    });

    const list = (await server.api('/api/bookings?owner=Nam')).body;
    const postTarget = list.find((b) => b.date === date && b.title === 'Hủy qua POST');
    const singleTarget = list.find((b) => b.date === date && b.title === 'Following trên lịch lẻ');

    const postCancel = await server.api(`/api/bookings/${postTarget.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(postCancel.status, 200);
    assert.deepEqual(postCancel.body, {
      ok: true,
      id: postTarget.id,
      status: 'cancelled',
      cancelledIds: [postTarget.id],
    });

    const repeatCancel = await server.api(`/api/bookings/${postTarget.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(repeatCancel.status, 200);
    assert.deepEqual(repeatCancel.body, {
      ok: true,
      id: postTarget.id,
      status: 'cancelled',
      cancelledIds: [],
    });

    const singleFollowing = await server.api(`/api/bookings/${singleTarget.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(singleFollowing.status, 200);
    assert.deepEqual(singleFollowing.body, {
      ok: true,
      id: singleTarget.id,
      status: 'cancelled',
      cancelledIds: [singleTarget.id],
    });
  });

  it('PATCH cancel following returns 409 when all remaining occurrences in series have started or passed', async () => {
    const startDate = localIsoDate(-14);
    const created = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Chuỗi quá khứ hoàn toàn',
        date: startDate,
        startTime: '00:00',
        endTime: '23:59',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(created.status, 201);

    const occs = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === created.body.seriesId,
    );
    assert.equal(occs.length, 2);

    const res = await server.api(`/api/bookings/${occs[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  });

  it('PATCH reschedule rejects broken JSON, uses slot freed by cancellation, and updates only one occurrence in a series', async () => {
    const broken = await server.api('/api/bookings/1/reschedule', {
      method: 'PATCH',
      body: '{bad',
    });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error, 'Dữ liệu không hợp lệ');

    const date = '2032-08-01';
    const series = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Chuỗi đổi giờ 1 buổi',
        date,
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(series.status, 201);

    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Hà',
        title: 'Slot sẽ trống',
        date,
        startTime: '13:00',
        endTime: '14:00',
      }),
    });

    const list = (await server.api('/api/bookings')).body;
    const occs = list.filter((b) => b.seriesId === series.body.seriesId);
    const freed = list.find((b) => b.date === date && b.title === 'Slot sẽ trống');

    await server.api(`/api/bookings/${freed.id}/cancel`, {method: 'PATCH'});

    const moved = await server.api(`/api/bookings/${occs[0].id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '13:00', endTime: '14:00'}),
    });
    assert.equal(moved.status, 200);
    assert.deepEqual(moved.body, {
      ok: true,
      id: occs[0].id,
      startTime: '13:00',
      endTime: '14:00',
    });

    const after = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === series.body.seriesId,
    );
    assert.equal(after[0].startTime, '13:00');
    assert.equal(after[0].endTime, '14:00');
    assert.equal(after[1].startTime, '09:00');
    assert.equal(after[1].endTime, '10:00');

    const room1 = (await server.api(`/api/rooms?date=${date}`)).body.find((r) => r.id === 1);
    assert.deepEqual(room1.bookedSlots, [{startTime: '13:00', endTime: '14:00'}]);
  });

  it('returns generic 404 for unknown API paths, non-numeric cancel id, and POST reschedule', async () => {
    for (const [path, method] of [
      ['/api/unknown', 'GET'],
      ['/api/bookings/abc/cancel', 'PATCH'],
      ['/api/bookings/1/reschedule', 'POST'],
    ]) {
      const res = await server.api(path, {method});
      assert.equal(res.status, 404);
      assert.equal(res.body.error, 'Không tìm thấy');
    }
  });
});

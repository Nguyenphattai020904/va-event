process.env.ADMIN_SECRET = "test-secret";
process.env.API_BASE_URL = "http://localhost:3000";
process.env.CHECKIN_BASE_URL = "http://localhost:3000";
process.env.PUBLIC_BASE_URL = "http://localhost:3000";
process.env.ZALO_WEBHOOK_SECRET = "test-secret";

const request = require("supertest");

jest.mock("../services/guestService", () => ({
  getGuestProfile: jest.fn(),
  getGuestQr: jest.fn(),
}));

jest.mock("../services/checkinService", () => ({
  confirmCheckin: jest.fn(),
}));

jest.mock("../services/adminService", () => ({
  sendInviteForEvent: jest.fn(),
  listGuestsForEvent: jest.fn(),
  sendLuckyForGuests: jest.fn(),
  sendLuckyForGuestsRound2: jest.fn(),
  sendLucky2Manual: jest.fn(),
  createManualGuest: jest.fn(),
  registerFollowerGuest: jest.fn(),
  setGuestEligibility: jest.fn(),
}));

const guestService = require("../services/guestService");
const checkinService = require("../services/checkinService");
const adminService = require("../services/adminService");

const { app } = require("../app");
const adminAuthHeader = { Authorization: "Bearer test-secret" };

describe("API routes", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("serves config bundle", async () => {
    const res = await request(app).get("/config.js");
    expect(res.status).toBe(200);
    expect(res.text).toContain("window.APP_CONFIG");
  });

  it("returns guest info", async () => {
    const mockGuest = {
      id: 1,
      uuid: "abc",
      full_name: "Test Guest",
      department_name: "Dept",
      event_name: "Event",
      seat: "A1",
      lucky_number: null,
      is_checkin: false,
      checkin_at: null,
      event_id: 10,
    };
    guestService.getGuestProfile.mockResolvedValueOnce(mockGuest);

    const res = await request(app).get("/api/guests/abc");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, guest: mockGuest });
    expect(guestService.getGuestProfile).toHaveBeenCalledWith("abc");
  });

  it("returns 404 when guest not found", async () => {
    guestService.getGuestProfile.mockResolvedValueOnce(null);
    const res = await request(app).get("/api/guests/unknown");
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
  });

  it("returns guest QR code", async () => {
    const dataUrl = "data:image/svg+xml;base64,AAA";
    guestService.getGuestQr.mockResolvedValueOnce(dataUrl);
    const res = await request(app).get("/api/guests/abc/qr");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, qr_code: dataUrl });
    expect(guestService.getGuestQr).toHaveBeenCalledWith(
      "abc",
      expect.any(String),
    );
  });

  it("returns 404 when QR guest missing", async () => {
    guestService.getGuestQr.mockResolvedValueOnce(null);
    const res = await request(app).get("/api/guests/missing/qr");
    expect(res.status).toBe(404);
  });

  it("rejects checkin confirm without code", async () => {
    const res = await request(app).post("/api/checkin/confirm").send({});
    expect(res.status).toBe(400);
    expect(checkinService.confirmCheckin).not.toHaveBeenCalled();
  });

  it("confirms checkin and returns lucky number", async () => {
    checkinService.confirmCheckin.mockResolvedValueOnce({
      status: "OK",
      luckyNumber: "123",
      guest: { eligible_lucky: true },
    });
    const res = await request(app)
      .post("/api/checkin/confirm")
      .send({ code: "abc" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      lucky_number: "123",
      already: false,
      eligible: true,
    });
    expect(checkinService.confirmCheckin).toHaveBeenCalledWith("abc");
  });

  it("handles already checked in guest", async () => {
    checkinService.confirmCheckin.mockResolvedValueOnce({
      status: "ALREADY",
      luckyNumber: "555",
      guest: { eligible_lucky: false },
    });
    const res = await request(app)
      .post("/api/checkin/confirm")
      .send({ code: "abc" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      lucky_number: "555",
      already: true,
      eligible: false,
    });
  });

  it("handles guest without prize eligibility", async () => {
    checkinService.confirmCheckin.mockResolvedValueOnce({
      status: "NO_PRIZE",
      guest: { eligible_lucky: false },
    });
    const res = await request(app)
      .post("/api/checkin/confirm")
      .send({ code: "abc" });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.eligible).toBe(false);
    expect(res.body.lucky_number).toBeNull();
  });

  it("blocks admin invite when bearer token missing", async () => {
    const res = await request(app).post("/admin/zns/send-invite").send({ event_id: 1 });
    expect(res.status).toBe(401);
    expect(adminService.sendInviteForEvent).not.toHaveBeenCalled();
  });

  it("requires event_id for admin invite", async () => {
    const res = await request(app)
      .post("/admin/zns/send-invite")
      .set(adminAuthHeader)
      .send({});
    expect(res.status).toBe(400);
  });

  it("sends invite when payload valid", async () => {
    const detail = { ok: true, total: 1, sent: 1 };
    adminService.sendInviteForEvent.mockResolvedValueOnce(detail);
    const res = await request(app)
      .post("/admin/zns/send-invite")
      .set(adminAuthHeader)
      .send({ event_id: 5, dry_run: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(detail);
    expect(adminService.sendInviteForEvent).toHaveBeenCalledWith({
      eventId: 5,
      dryRun: false,
    });
  });

  it("blocks admin guest list when bearer token missing", async () => {
    const res = await request(app).get("/admin/guests").query({ event_id: 1 });
    expect(res.status).toBe(401);
    expect(adminService.listGuestsForEvent).not.toHaveBeenCalled();
  });

  it("returns admin guest list", async () => {
    const guests = [{ id: 1, full_name: "Guest" }];
    adminService.listGuestsForEvent.mockResolvedValueOnce(guests);
    const res = await request(app)
      .get("/admin/guests")
      .set(adminAuthHeader)
      .query({ event_id: 2 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, guests });
    expect(adminService.listGuestsForEvent).toHaveBeenCalledWith("2", {
      status: undefined,
      q: undefined,
    });
  });

  it("rejects send lucky without ids", async () => {
    const res = await request(app)
      .post("/admin/zns/send-lucky")
      .set(adminAuthHeader)
      .send({});
    expect(res.status).toBe(400);
    expect(adminService.sendLuckyForGuests).not.toHaveBeenCalled();
  });

  it("sends lucky ZNS for selected guests", async () => {
    const detail = { ok: true, total: 2, sent: 2 };
    adminService.sendLuckyForGuests.mockResolvedValueOnce(detail);
    const res = await request(app)
      .post("/admin/zns/send-lucky")
      .set(adminAuthHeader)
      .send({ guest_ids: [1, 2] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(detail);
    expect(adminService.sendLuckyForGuests).toHaveBeenCalledWith({
      guestIds: [1, 2],
    });
  });

  it("sends lucky round 2 ZNS for selected guests", async () => {
    const detail = { ok: true, total: 2, sent: 2 };
    adminService.sendLuckyForGuestsRound2.mockResolvedValueOnce(detail);
    const res = await request(app)
      .post("/admin/zns/send-lucky-2")
      .set(adminAuthHeader)
      .send({ guest_ids: [1, 2] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(detail);
    expect(adminService.sendLuckyForGuestsRound2).toHaveBeenCalledWith({
      guestIds: [1, 2],
    });
  });

  it("blocks manual guest creation when bearer token missing", async () => {
    const res = await request(app).post("/admin/guests").send({});
    expect(res.status).toBe(401);
    expect(adminService.createManualGuest).not.toHaveBeenCalled();
  });

  it("creates manual guest", async () => {
    const payload = {
      event_id: 2,
      full_name: "Manual",
      phone: "0912345678",
    };
    adminService.createManualGuest.mockResolvedValueOnce({
      uuid: "abc",
      lucky_number: "123",
    });
    const res = await request(app)
      .post("/admin/guests")
      .set(adminAuthHeader)
      .send(payload);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(adminService.createManualGuest).toHaveBeenCalled();
  });

  it("updates guest eligibility", async () => {
    adminService.setGuestEligibility.mockResolvedValueOnce({ ok: true });
    const res = await request(app)
      .post("/admin/guests/1/eligibility")
      .set(adminAuthHeader)
      .send({ eligible: true });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(adminService.setGuestEligibility).toHaveBeenCalledWith({
      guestId: 1,
      eligible: true,
    });
  });

  it("blocks webhook follow when secret invalid", async () => {
    const res = await request(app)
      .post("/webhooks/zalo/follow")
      .send({ secret: "bad" });
    expect(res.status).toBe(403);
    expect(adminService.registerFollowerGuest).not.toHaveBeenCalled();
  });

  it("handles webhook follow", async () => {
    adminService.registerFollowerGuest.mockResolvedValueOnce({ uuid: "abc" });
    const res = await request(app).post("/webhooks/zalo/follow").send({
      secret: "test-secret",
      event_id: 1,
      full_name: "Follower",
      phone: "0912300000",
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, guest: { uuid: "abc" } });
    expect(adminService.registerFollowerGuest).toHaveBeenCalledWith({
      eventId: 1,
      full_name: "Follower",
      phone: "0912300000",
      department_name: undefined,
      headquarter: undefined,
    });
  });
});

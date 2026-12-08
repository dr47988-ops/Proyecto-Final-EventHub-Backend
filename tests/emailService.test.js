const { mockClient } = require("aws-sdk-client-mock");
const { SESv2Client, SendEmailCommand } = require("@aws-sdk/client-sesv2");

const sesMock = mockClient(SESv2Client);

const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendReservationConfirmedEmail,
  sendReservationCancelledEmail,
  sendEventReminderEmail
} = require("../src/services/emailService");

const reservation = {
  attendeeName: "Ana <script>",
  eventTitle: "Concierte & Co",
  eventDate: new Date("2027-01-15T20:00:00Z"),
  quantity: 2,
  unitPrice: 5000,
  tickets: [{ code: "11111111-1111-4111-8111-111111111111" }, { code: "22222222-2222-4222-8222-222222222222" }]
};

const lastInput = () => sesMock.commandCalls(SendEmailCommand)[0].args[0].input;

beforeEach(() => {
  sesMock.reset();
  sesMock.on(SendEmailCommand).resolves({ MessageId: "msg-1" });
  process.env.SES_FROM = "remitente@test.com";
  process.env.FRONTEND_URL = "http://front.test";
});

afterAll(() => {
  delete process.env.SES_FROM;
});

describe("emailService con Amazon SES", () => {
  test("El correo de verificación sale desde SES_FROM con el enlace del frontend", async () => {
    await expect(sendVerificationEmail("user@test.com", "tok en")).resolves.toBe("msg-1");

    const input = lastInput();
    expect(input.FromEmailAddress).toBe("remitente@test.com");
    expect(input.Destination.ToAddresses).toEqual(["user@test.com"]);
    expect(input.Content.Simple.Subject.Data).toBe("Verifica tu correo - EventHub");
    expect(input.Content.Simple.Body.Text.Data).toContain("http://front.test/verify-email?token=tok%20en");
  });

  test("El correo de recuperación incluye el enlace para restablecer", async () => {
    await sendPasswordResetEmail("user@test.com", "abc");
    expect(lastInput().Content.Simple.Body.Text.Data).toContain("http://front.test/reset-password?token=abc");
  });

  test("La confirmación de reserva lista los códigos y escapa el HTML", async () => {
    await sendReservationConfirmedEmail("ana@test.com", reservation);

    const { Subject, Body } = lastInput().Content.Simple;
    expect(Subject.Data).toBe("Reserva confirmada: Concierte & Co - EventHub");
    expect(Body.Text.Data).toContain(reservation.tickets[1].code);
    expect(Body.Text.Data).toContain("Total: 10000");
    expect(Body.Html.Data).toContain("Ana &lt;script&gt;");
    expect(Body.Html.Data).toContain("Concierte &amp; Co");
    expect(Body.Html.Data).not.toContain("<script>");
    expect(Body.Html.Data).toContain("http://front.test/reservations");
  });

  test("La cancelación y el recordatorio usan su propio asunto", async () => {
    await sendReservationCancelledEmail("ana@test.com", reservation);
    await sendEventReminderEmail("ana@test.com", reservation);

    const subjects = sesMock.commandCalls(SendEmailCommand)
      .map((call) => call.args[0].input.Content.Simple.Subject.Data);
    expect(subjects).toEqual([
      "Reserva cancelada: Concierte & Co - EventHub",
      "Recordatorio: Concierte & Co es pronto - EventHub"
    ]);
  });

  test("Sin SES_FROM no se llama a SES y se informa el error", async () => {
    delete process.env.SES_FROM;
    await expect(sendVerificationEmail("user@test.com", "abc")).rejects.toThrow("SES_FROM");
    expect(sesMock.commandCalls(SendEmailCommand)).toHaveLength(0);
  });

  test("Los errores de SES se propagan a quien llama", async () => {
    sesMock.on(SendEmailCommand).rejects(new Error("Email address is not verified"));
    await expect(sendPasswordResetEmail("x@test.com", "abc")).rejects.toThrow("not verified");
  });
});

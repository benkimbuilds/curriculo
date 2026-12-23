import { describe, expect, it } from "vitest";

import {
  adminCreatedAccountEmail,
  cohortInvitationEmail,
  passwordResetEmail,
  resolvePrimaryWelcomeRole,
  verificationEmail,
  welcomeEmail,
} from "./templates";

describe("mail templates", () => {
  it("escapes user and URL values in HTML", () => {
    const message = verificationEmail("<script>alert(1)</script>", "https://example.test/?a=1&b=2");
    expect(message.html).not.toContain("<script>");
    expect(message.html).toContain("&lt;script&gt;");
    expect(message.html).toContain("a=1&amp;b=2");
  });

  it("renders a minimal welcome email with brand cues and CTA", () => {
    const message = welcomeEmail("Ana Ruiz", "https://example.test/verify?token=abc");

    expect(message.subject.toLowerCase()).toContain("verifica");
    expect(message.subject.toLowerCase()).toContain("bienvenida");
    expect(message.text).toContain("https://example.test/verify?token=abc");
    expect(message.html).toContain("primer paso");
    expect(message.html).toContain("tiempo que inviertas y compartas con la comunidad");
    expect(message.html).toContain("Bienvenido a");
    expect(message.html).toContain(">Iquiti</strong>, Ana.");
    expect(message.html).not.toContain("ya está creada");
    expect(message.html).toContain("Verificar correo");
    expect(message.html).toContain("iquiti.mx");
    expect(message.html).toContain("Comunidad");
    expect(message.html).toContain("/brand/iquiti/logotipo-Iquiti.png");
    expect(message.html).toContain("Manrope");
    expect(message.html).toContain("#583877");
    expect(message.html).toContain("#B2F3BD");
    expect(message.html).toContain("#3E2754");
    expect(message.html).toContain('href="https://example.test/verify?token=abc"');
  });

  it("keeps password reset on the same shell", () => {
    const message = passwordResetEmail("Diego", "https://example.test/reset/token");
    expect(message.subject).toContain("Restablece tu contraseña");
    expect(message.html).toContain("Restablecer contraseña");
    expect(message.html).toContain("recupera tu acceso");
    expect(message.html).toContain("iquiti.mx");
    expect(message.html).toContain("#583877");
    expect(message.html).toContain("border-radius:999px");
    expect(message.text).toContain("https://example.test/reset/token");
  });

  it("renders cohort invitations on the same shell", () => {
    const message = cohortInvitationEmail("Cohorte Alpha <test>", "https://example.test/registro");
    expect(message.subject).toContain("Invitación a Cohorte Alpha <test>");
    expect(message.html).toContain("Cohorte Alpha &lt;test&gt;");
    expect(message.html).not.toContain("Cohorte Alpha <test>");
    expect(message.html).toContain("Continuar registro");
    expect(message.html).toContain("iquiti.mx");
    expect(message.text).toContain("https://example.test/registro");
  });

  it("picks the highest-priority role for welcome copy", () => {
    expect(resolvePrimaryWelcomeRole(["student", "partner_developer"])).toBe("partner_developer");
    expect(resolvePrimaryWelcomeRole(["partner_developer", "administrator"])).toBe("administrator");
    expect(resolvePrimaryWelcomeRole([])).toBe("student");
  });

  it("personalizes admin-created welcome email by primary role", () => {
    const partnerMail = adminCreatedAccountEmail(
      "Sofía Partner",
      "sofia@example.test",
      "TempPass123!",
      "https://example.test/iniciar-sesion",
      ["partner_developer"],
    );
    expect(partnerMail.subject.toLowerCase()).toContain("partner");
    expect(partnerMail.html).toContain("Bienvenido, partner");
    expect(partnerMail.html).toContain("consola de integraciones");
    expect(partnerMail.html).toContain("Ir a integraciones");
    expect(partnerMail.html).not.toContain("estudiante");

    const studentMail = adminCreatedAccountEmail(
      "Luis Estudiante",
      "luis@example.test",
      "TempPass123!",
      "https://example.test/iniciar-sesion",
      ["student"],
    );
    expect(studentMail.html).toContain("estudiante");
    expect(studentMail.subject).toContain("Iquiti Comunidad");
  });
});

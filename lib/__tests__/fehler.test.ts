import { describe, expect, it } from "vitest";
import { fehlerText } from "../fehler";

describe("fehlerText", () => {
  it("nimmt den String aus eigenen Handlern", () => {
    expect(fehlerText({ error: "MFA-Code erforderlich" }, "Fallback")).toBe(
      "MFA-Code erforderlich"
    );
  });

  it("packt Vercels verschachtelte Fehlerobjekte aus", () => {
    // Genau diese Form lieferte „[object Object]" in der Oberfläche
    expect(
      fehlerText(
        { error: { message: "Protected deployment", code: "401" } },
        "Fallback"
      )
    ).toBe("Protected deployment");
  });

  it("fällt bei unbrauchbaren Formen auf den Fallback zurück", () => {
    expect(fehlerText({ error: {} }, "Fallback")).toBe("Fallback");
    expect(fehlerText({ error: "" }, "Fallback")).toBe("Fallback");
    expect(fehlerText({ error: "   " }, "Fallback")).toBe("Fallback");
    expect(fehlerText({ error: 42 }, "Fallback")).toBe("Fallback");
    expect(fehlerText({}, "Fallback")).toBe("Fallback");
    expect(fehlerText(null, "Fallback")).toBe("Fallback");
    expect(fehlerText("kaputt", "Fallback")).toBe("Fallback");
  });

  it("gibt nie '[object Object]' zurück", () => {
    const formen = [
      { error: { irgendwas: true } },
      { error: [1, 2, 3] },
      { error: { message: 5 } },
    ];
    for (const f of formen) {
      expect(fehlerText(f, "Fallback")).not.toContain("[object");
    }
  });
});

import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceShell } from "../components/workspace-shell";
import { ScanResults } from "../components/scanner/scan-results";
import { assessDeterministically } from "../lib/scam/engine";
import { type ScanInput } from "../lib/scam/contracts";
import { type ScanResponse } from "../lib/scam/scan-contracts";
import { buildScanRequest, EMPTY_DRAFT, NO_CONSENT, REQUEST_TIMEOUT_MS, requestScan } from "../lib/scanner-client";

export function fixture(input: ScanInput = { mode: "text", content: "Send your OTP immediately.", exposure: "received" }): ScanResponse {
  return { assessment: assessDeterministically(input), imageAnalysis: { status: input.mode === "screenshot" ? "unavailable" : "not_requested", transcription: null, provenance: "ai_inference", limitation: "Image analysis unavailable. Only optional context can be assessed." }, reputation: [], imageUrls: [], notices: [] };
}
const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(jsonResponse(fixture()));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:synthetic-preview");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// Preserve the starter's landmark/axe, form validation and example/reset checks for the real scanner.
describe("WorkspaceShell UI & Accessibility", () => {
  it("renders accessible landmarks and has no axe violations", async () => {
    const { container } = render(<WorkspaceShell />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByLabelText(/message or suspicious text/i)).toBeInTheDocument();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("announces validation errors on empty submission", async () => {
    render(<WorkspaceShell />);
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter between 1 and 8,000/i);
    expect(screen.getByLabelText(/message or suspicious text/i)).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("loads a synthetic example, renders real response, highlights evidence and resets", async () => {
    const { container } = render(<WorkspaceShell />);
    await userEvent.click(screen.getByText("Try a synthetic example"));
    await userEvent.click(screen.getByRole("button", { name: "Banking / KYC phishing" }));
    expect((screen.getByLabelText(/message or suspicious text/i) as HTMLTextAreaElement).value).toContain("OTP");
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("heading", { name: "Risk assessment" });
    const init = fetchMock.mock.calls[0]![1];
    expect(JSON.parse(init.body).consent).toMatchObject({ gemini: false, safeBrowsing: false });
    expect(screen.getByText("55 / 100")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Submitted content with supported phrases highlighted"));
    expect(container.querySelectorAll("mark").length).toBeGreaterThan(0);
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Clear / new scan" }));
    expect(screen.getByLabelText(/message or suspicious text/i)).toHaveValue("");
    expect(screen.queryByRole("heading", { name: "Risk assessment" })).not.toBeInTheDocument();
  });
  it("requires sensitive-content review, serializes opt-in, and clears review on edits", async () => {
    render(<WorkspaceShell />);
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "Send your OTP immediately." } });
    await userEvent.click(screen.getByLabelText(/use gemini/i));
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/review the content/i);
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText(/i reviewed the content/i));
    await userEvent.click(screen.getByLabelText(/check url reputation/i));
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("heading", { name: "Risk assessment" });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).consent).toEqual({ gemini: true, safeBrowsing: true, reviewedNonSensitive: true, disclosureVersion: "2026-12-06" });
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "changed" } });
    expect(screen.getByLabelText(/i reviewed the content/i)).not.toBeChecked();
    expect(screen.queryByRole("heading", { name: "Risk assessment" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear / new scan" }));
    expect(screen.getByLabelText(/use gemini/i)).not.toBeChecked();
    expect(screen.getByLabelText(/check url reputation/i)).not.toBeChecked();
  });
  it("supports URL and email modes and validation without linkifying destinations", async () => {
    render(<WorkspaceShell />);
    await userEvent.click(screen.getByRole("radio", { name: "Website URL" }));
    fireEvent.change(screen.getByLabelText("Website URL", { selector: "input[type=text]" }), { target: { value: "javascript:alert(1)" } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/absolute HTTP or HTTPS/i);
    await userEvent.click(screen.getByRole("radio", { name: "Email" }));
    fireEvent.change(screen.getByLabelText("Email body"), { target: { value: "Send your OTP immediately." } });
    fireEvent.change(screen.getByLabelText("Optional sender"), { target: { value: "Bank <notice@example.com>" } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("heading", { name: "Risk assessment" });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).input).toMatchObject({ mode: "email", sender: "Bank <notice@example.com>" });
    expect(screen.queryByRole("link", { name: /example.com/ })).not.toBeInTheDocument();
  });
  it("validates screenshot uploads, previews, serializes multipart and revokes preview on removal", async () => {
    render(<WorkspaceShell />);
    await userEvent.click(screen.getByRole("radio", { name: "Screenshot" }));
    const input = screen.getByLabelText("Screenshot file");
    fireEvent.change(input, { target: { files: [new File(["bad"], "bad.gif", { type: "image/gif" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/PNG, JPEG or WebP/);
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.png", { type: "image/png" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/3 MiB/);
    const file = new File(["synthetic bytes"], "sample.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole("img")).toHaveAttribute("src", "blob:synthetic-preview");
    fireEvent.change(screen.getByLabelText("Optional screenshot context"), { target: { value: "Send your OTP." } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("heading", { name: "Risk assessment" });
    const init = fetchMock.mock.calls[0]![1];
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get("image").name).toBe("sample.png");
    expect(init.body.get("context")).toBe("Send your OTP.");
    expect(init.headers).toBeUndefined();
    await userEvent.click(screen.getByRole("button", { name: "Remove screenshot" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:synthetic-preview");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("handles dropped files and rejects multiple files", async () => {
    render(<WorkspaceShell />);
    await userEvent.click(screen.getByRole("radio", { name: "Screenshot" }));
    const drop = screen.getByLabelText("Screenshot file").parentElement!;
    fireEvent.drop(drop, { dataTransfer: { files: [new File(["ok"], "drop.webp", { type: "image/webp" })] } });
    expect(screen.getByText(/drop.webp/)).toBeInTheDocument();
    fireEvent.drop(drop, { dataTransfer: { files: [new File(["a"], "a.png"), new File(["b"], "b.png")] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/one screenshot/);
  });
  it("prevents duplicate requests, cancels and ignores an old completion after a newer scan", async () => {
    let resolveOld!: (response: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { resolveOld = resolve; }));
    render(<WorkspaceShell />);
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "Send your OTP immediately." } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("button", { name: "Analyzing…" })).toBeDisabled();
    fireEvent.submit((screen.getByRole("button", { name: "Analyzing…" }) as HTMLButtonElement).form!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Cancel analysis" }));
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
    fetchMock.mockResolvedValueOnce(jsonResponse(fixture({ mode: "text", content: "Library closes Friday.", exposure: "received" })));
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "Library closes Friday." } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByText("No score available");
    await act(async () => { resolveOld(jsonResponse(fixture())); });
    expect(screen.getByText("No score available")).toBeInTheDocument();
    expect(screen.queryByText("55 / 100")).not.toBeInTheDocument();
  });
  it("recovers from a network error with a new actual request", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("private upstream details"));
    render(<WorkspaceShell />);
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "Send your OTP immediately." } });
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent(/network connection failed/i);
    await userEvent.click(screen.getByRole("button", { name: "Analyze" }));
    await screen.findByRole("heading", { name: "Risk assessment" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("bounds request time and announces a timeout", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")))));
    render(<WorkspaceShell />);
    fireEvent.change(screen.getByLabelText(/message or suspicious text/i), { target: { value: "Send your OTP." } });
    fireEvent.submit((screen.getByRole("button", { name: "Analyze" }) as HTMLButtonElement).form!);
    await act(async () => { await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS); });
    expect(screen.getByRole("alert")).toHaveTextContent(/timed out/i);
    expect(screen.getByRole("button", { name: "Analyze" })).toBeEnabled();
  });
  it("updates all four exposure stages from the shared registry without API requests", async () => {
    render(<WorkspaceShell />);
    expect(screen.getByRole("link", { name: "Sanchar Saathi Chakshu" })).toHaveAttribute("href", "https://www.sancharsaathi.gov.in/");
    await userEvent.selectOptions(screen.getByLabelText("What happened so far?"), "clicked");
    expect(screen.getByText(/close the page/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("What happened so far?"), "disclosed");
    expect(screen.getByRole("link", { name: "National Cyber Crime Reporting Portal" })).toHaveAttribute("href", "https://cybercrime.gov.in/");
    await userEvent.selectOptions(screen.getByLabelText("What happened so far?"), "paid");
    expect(screen.getByRole("link", { name: "Financial cybercrime helpline 1930" })).toHaveAttribute("href", "tel:1930");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("response and input boundaries", () => {
  it.each([400, 413, 415, 429, 500, 408])("sanitizes HTTP %s errors", async status => {
    fetchMock.mockResolvedValueOnce(new Response("sensitive upstream error", { status }));
    await expect(requestScan({}, new AbortController().signal)).rejects.toThrow(status === 429 ? /60 seconds/ : status === 408 || status === 500 ? /could not be completed/ : /server rejected/);
  });
  it.each([{}, { assessment: { risk: { score: 0 } } }, "not json"]) ("rejects invalid response contracts %#", async body => {
    fetchMock.mockResolvedValueOnce(jsonResponse(body));
    await expect(requestScan({}, new AbortController().signal)).rejects.toThrow(/invalid response/);
  });
  it("bounds streamed response bytes", async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array(1024 * 1024 + 1), { headers: { "content-type": "application/json" } }));
    await expect(requestScan({}, new AbortController().signal)).rejects.toThrow(/size limit/);
  });
  it("rejects non-JSON bodies and out-of-range reputation dates without rendering them", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>unexpected</html>", { headers: { "content-type": "text/html" } }));
    await expect(requestScan({}, new AbortController().signal)).rejects.toThrow(/unexpected response/);
    const result = fixture();
    result.reputation = [{ url: "https://example.com/", origin: "submitted_text", status: "provider_unavailable", threatTypes: [], checkedAt: 9e15, validUntil: null }];
    fetchMock.mockResolvedValueOnce(jsonResponse(result));
    await expect(requestScan({}, new AbortController().signal)).rejects.toThrow(/invalid response/);
  });
  it.each(["image/png", "image/jpeg", "image/webp"])("accepts the exact 3 MiB screenshot boundary for %s", mime => {
    const file = new File([new Uint8Array(3 * 1024 * 1024)], "boundary", { type: mime });
    const init = buildScanRequest({ ...EMPTY_DRAFT, mode: "screenshot", file }, NO_CONSENT);
    expect((init.body as FormData).get("image")).toBe(file);
  });
  it.each(["ftp://example.com", "https://example.com/has space", "https:\\example.com", "example.com", "javascript:alert(1)"]) ("uses backend URL restrictions: %s", url => {
    expect(() => buildScanRequest({ ...EMPTY_DRAFT, mode: "url", url }, NO_CONSENT)).toThrow(/absolute HTTP or HTTPS/);
  });
  it("accepts backend HTTP URL formats, trims outer whitespace, and preserves URL input", () => {
    const init = buildScanRequest({ ...EMPTY_DRAFT, mode: "url", url: " HTTP://example.com:8080/path?q=1#part " }, NO_CONSENT);
    expect(JSON.parse(init.body as string).input.url).toBe("HTTP://example.com:8080/path?q=1#part");
  });
  it("rejects oversized text, sender, context and absent screenshots", () => {
    expect(() => buildScanRequest({ ...EMPTY_DRAFT, content: "a".repeat(8001) }, NO_CONSENT)).toThrow();
    expect(() => buildScanRequest({ ...EMPTY_DRAFT, mode: "email", content: "hi", sender: "a".repeat(321) }, NO_CONSENT)).toThrow();
    expect(() => buildScanRequest({ ...EMPTY_DRAFT, mode: "screenshot" }, NO_CONSENT)).toThrow(/choose a screenshot/i);
    expect(() => buildScanRequest({ ...EMPTY_DRAFT, mode: "screenshot", file: new File(["ok"], "ok.png", { type: "image/png" }), context: "a".repeat(8001) }, NO_CONSENT)).toThrow(/context/i);
  });
});

describe("assessment presentation", () => {
  it("distinguishes reviewed no-indicator messages without manufacturing a score or safety guarantee", () => {
    const content = "The college library will close at 5 pm on Friday.";
    const result = fixture({ mode: "text", content, exposure: "received" });
    result.assessment.contextReview = { status: "assessable", source: { field: "content", start: 0, end: content.length, snippet: content }, provenance: "ai_inference" };
    result.assessment.risk = { ...result.assessment.risk, status: "no_indicators", severity: "low" };
    render(<ScanResults result={result} />);
    expect(screen.getByText("Low detected risk — no scam indicators found")).toBeInTheDocument();
    expect(screen.getByText("No numerical index assigned")).toBeInTheDocument();
    expect(screen.queryByText("No score available")).not.toBeInTheDocument();
    expect(screen.queryByText("0 / 100")).not.toBeInTheDocument();
    expect(screen.getByText(/Context review \(AI inference, not independent verification\)/)).toBeInTheDocument();
    expect(screen.getByText(/does not verify the sender/)).toBeInTheDocument();
  });
  it("renders disabled and unrequested provider states without implying missing credentials", () => {
    const result = fixture();
    result.assessment.providers = [{ provider: "gemini", availability: "not_checked", status: "not_assessed", detail: "Not requested." }, { provider: "safe_browsing", availability: "disabled", status: "not_assessed", detail: "Disabled by server configuration." }];
    render(<ScanResults result={result} />);
    expect(screen.getByText(/Availability: not checked/)).toBeInTheDocument();
    expect(screen.getByText(/Availability: disabled/)).toBeInTheDocument();
    expect(screen.queryByText(/Availability: not configured/)).not.toBeInTheDocument();
  });
  it("shows nullable scores, unavailable providers and screenshot limitations", () => {
    const result = fixture({ mode: "screenshot", image: { bytes: new Uint8Array([137,80,78,71,13,10,26,10]), mimeType: "image/png" }, exposure: "received" });
    render(<ScanResults result={result} />);
    expect(screen.getByText("No score available")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Screenshot interpretation: unavailable" })).toBeInTheDocument();
    expect(screen.getByText(/only optional context can be assessed/i)).toBeInTheDocument();
  });
  it("renders potential Google warnings and links, then removes expired assessments", async () => {
    vi.useFakeTimers();
    const result = fixture({ mode: "url", url: "https://example.com/", exposure: "received" });
    result.reputation = [{ url: "https://example.com/", origin: "submitted_text", status: "threat_match", threatTypes: ["MALWARE"], checkedAt: Date.now(), validUntil: Date.now() + 5000 }];
    result.notices = [{ kind: "google_threat_warning", subject: "https://example.com/", text: "This destination may be risky. Google can miss threats or flag benign sites.", attribution: "Advisory provided by Google", learnMore: ["https://support.google.com/webmasters/answer/6350487", "https://evil.example.com/"] }];
    render(<ScanResults result={result} />);
    expect(screen.getByRole("link", { name: "Advisory provided by Google" })).toHaveAttribute("href", "https://developers.google.com/safe-browsing/v4/support");
    expect(screen.queryByRole("link", { name: /evil/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "https://example.com/" })).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(screen.getByRole("heading", { name: "Assessment expired" })).toBeInTheDocument();
    expect(screen.queryByText("Advisory provided by Google")).not.toBeInTheDocument();
  });
  it("does not attribute local findings to Google and keeps hostile content inert", () => {
    const result = fixture({ mode: "text", content: "<img src=x onerror=alert(1)> Send your OTP immediately. https://evil.example.org/", exposure: "received" });
    const { container } = render(<ScanResults result={result} />);
    expect(screen.queryByText("Advisory provided by Google")).not.toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('a[href="https://evil.example.org/"]')).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
  });
  it("distinguishes completed no-match from unavailable reputation", () => {
    const result = fixture();
    result.reputation = [{ url: "https://example.com/", origin: "submitted_text", status: "no_known_match", threatTypes: [], checkedAt: Date.now(), validUntil: Date.now() + 5000 }, { url: "https://example.org/", origin: "submitted_text", status: "provider_unavailable", threatTypes: [], checkedAt: null, validUntil: null }];
    render(<ScanResults result={result} />);
    expect(screen.getByText(/Completed: no known threat match/)).toBeInTheDocument();
    expect(screen.getByText("provider unavailable")).toBeInTheDocument();
  });
});

"use client";

import * as React from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  InfinityIcon,
  LoaderIcon,
  QrCodeIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { copyToClipboard } from "@/lib/cryptoBrowser";

interface PairedUserSummary {
  id: string;
  email: string;
  stuID: string;
  isAdmin: boolean;
  createdAt: string;
  cookieExpiresAt?: string | null;
  hasOAuth: boolean;
}

type Day = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
type Meal = "Breakfast" | "Lunch" | "Snack" | "Dinner";
type Floor = "ground" | "first";

const DAYS: { value: Day; label: string }[] = [
  { value: "MON", label: "Mon" },
  { value: "TUE", label: "Tue" },
  { value: "WED", label: "Wed" },
  { value: "THU", label: "Thu" },
  { value: "FRI", label: "Fri" },
  { value: "SAT", label: "Sat" },
  { value: "SUN", label: "Sun" },
];

const MEALS: Meal[] = ["Breakfast", "Lunch", "Snack", "Dinner"];

const FLOORS: { value: Floor; label: string }[] = [
  { value: "ground", label: "Ground Floor" },
  { value: "first", label: "First Floor" },
];

interface QrResult {
  qrCdId: string;
  mealName: string;
  facName: string;
  // Optional — only set by the meal-QR flow. When the operator-chosen floor
  // (facName) differs from the student's enrolled floor (enrolledFacNme), the
  // dialog surfaces a warning that the gate scanner may still reject the QR
  // (CAMU enforces enrollment server-side for the *_PERM* flow but appears to
  // honor the explicit facId for the meal-QR flow — empirical, untested at
  // scale).
  enrolledFacNme?: string;
  srvDte: string;
}

/**
 * Compute today's three-letter day-of-week (MON / TUE / ...) using the host's
 * local clock. Matches the backend's expected `day` enum used by the upstream
 * meal-list lookup.
 */
function computeTodayDay(): Day {
  const short = new Date()
    .toLocaleDateString("en-US", { weekday: "short" })
    .toUpperCase();
  const valid: Day[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  return (valid.find((d) => d === short) ?? "MON") as Day;
}

/**
 * Admin-only form that mints a cafeteria meal QR for a paired user, choosing
 * either floor explicitly. Lives inside the AdminSheet drawer — the parent
 * already gates on `isAdmin`, but the backend independently re-checks so
 * non-admins still get 403 if they probe the endpoint directly.
 *
 * On mount, fetches /api/admin/users to populate a dropdown of paired users
 * so the operator picks an entry instead of pasting a cuid. The backend
 * endpoint is admin-only and returns minimal display fields (no secrets).
 */
export function AdminCafeteriaQr() {
  const [targetUserId, setTargetUserId] = React.useState("");
  const [day, setDay] = React.useState<Day>("MON");
  const [meal, setMeal] = React.useState<Meal | "">("");
  const [floor, setFloor] = React.useState<Floor | "">("");

  const [pairedUsers, setPairedUsers] = React.useState<PairedUserSummary[]>([]);
  const [usersLoading, setUsersLoading] = React.useState(true);
  const [usersError, setUsersError] = React.useState<string | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [permSubmitting, setPermSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<QrResult | null>(null);
  const [copied, setCopied] = React.useState(false);

  // Default the day picker to today on first mount. Done in an effect (not
  // useState initializer) to keep the server-rendered HTML deterministic — if
  // we computed at module level the SSR HTML would mismatch the hydrated
  // value whenever the client and build clocks land on different days.
  React.useEffect(() => {
    setDay(computeTodayDay());
  }, []);

  // Fetch the paired-user list so the operator can pick one from a dropdown
  // rather than paste a cuid by hand.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/users", { cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as {
          users?: PairedUserSummary[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setUsersError(body.error ?? `Failed to load users (${res.status})`);
          return;
        }
        setPairedUsers(body.users ?? []);
      } catch (err) {
        if (!cancelled) {
          setUsersError(err instanceof Error ? err.message : "Network error");
        }
      } finally {
        if (!cancelled) setUsersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const formReady =
    targetUserId.trim().length > 0 && day && meal && floor && !submitting;
  const permanentReady =
    targetUserId.trim().length > 0 && !permSubmitting && !submitting;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formReady) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/cafeteria/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: targetUserId.trim(),
          day,
          meal,
          floor,
        }),
      });

      const data: Partial<QrResult> & {
        error?: string;
        details?: string;
        enrolledFacNme?: string;
      } = await response.json().catch(() => ({}));

      if (!response.ok) {
        const message =
          data?.error ||
          data?.details ||
          `Request failed (${response.status})`;
        setError(message);
        return;
      }

      if (!data.qrCdId) {
        setError("Backend returned no QR payload.");
        return;
      }

      setResult({
        qrCdId: data.qrCdId,
        mealName: data.mealName ?? meal,
        facName:
          data.facName ??
          (floor === "ground" ? "Ground Floor" : "First Floor"),
        enrolledFacNme: data.enrolledFacNme,
        srvDte: data.srvDte ?? "",
      });
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneratePermanent = async () => {
    if (!permanentReady) return;

    setPermSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/cafeteria/permanent-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: targetUserId.trim() }),
      });

      const data: { qrCdId?: string; error?: string; details?: string } =
        await response.json().catch(() => ({}));

      if (!response.ok) {
        const message =
          data?.error ||
          data?.details ||
          `Request failed (${response.status})`;
        setError(message);
        return;
      }

      if (!data.qrCdId) {
        setError("Backend returned no permanent QR payload.");
        return;
      }

      setResult({
        qrCdId: data.qrCdId,
        mealName: "Permanent QR",
        // Floor IS still locked — server-side, by the student's enrollment
        // record. The prQrCd payload itself carries no facId, but the gate
        // scanner resolves stuId → enrolled facility and rejects mismatches.
        // For cross-floor overrides, use the meal-QR form (it explicitly
        // sends facId in the request, which CAMU honors over enrollment).
        facName: "Student's enrolled floor only",
        srvDte: "",
      });
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setPermSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    const ok = await copyToClipboard(result.qrCdId);
    setCopied(ok);
    if (ok) {
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (!open) {
      setResult(null);
      setCopied(false);
    }
  };

  return (
    <>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <Label htmlFor="cafeteria-qr-user" className="text-xs">
            Target user
          </Label>
          <Select
            value={targetUserId}
            onValueChange={(value) => setTargetUserId(value)}
            disabled={submitting || usersLoading || pairedUsers.length === 0}
          >
            <SelectTrigger id="cafeteria-qr-user" className="w-full">
              <SelectValue
                placeholder={
                  usersLoading
                    ? "Loading paired users…"
                    : pairedUsers.length === 0
                      ? "No paired users found"
                      : "Pick a paired user"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {pairedUsers.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  <span className="font-medium">{u.email}</span>
                  <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                    {u.stuID.slice(-6)}
                    {u.isAdmin ? " · admin" : ""}
                    {!u.hasOAuth ? " · legacy" : ""}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {usersLoading
              ? "Fetching list of users with active sessions…"
              : usersError
                ? `Could not load users: ${usersError}`
                : pairedUsers.length === 0
                  ? "No users with an active CAMU cookie."
                  : `${pairedUsers.length} user${pairedUsers.length === 1 ? "" : "s"} with active session. "legacy" tag = no OAuth refresh chain (cookie-only; will stop working when cookie expires).`}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cafeteria-qr-day" className="text-xs">
            Day
          </Label>
          <Select
            value={day}
            onValueChange={(value) => setDay(value as Day)}
            disabled={submitting}
          >
            <SelectTrigger id="cafeteria-qr-day" className="w-full">
              <SelectValue placeholder="Pick a day" />
            </SelectTrigger>
            <SelectContent>
              {DAYS.map((d) => (
                <SelectItem key={d.value} value={d.value}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <fieldset className="space-y-2" disabled={submitting}>
          <legend className="text-xs font-medium leading-none">Meal</legend>
          <RadioGroup
            value={meal}
            onValueChange={(value) => setMeal(value as Meal)}
            className="grid grid-cols-2 gap-2"
          >
            {MEALS.map((m) => (
              <Label
                key={m}
                htmlFor={`cafeteria-qr-meal-${m}`}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-xs font-normal transition-colors hover:bg-accent has-[[data-state=checked]]:border-foreground/40 has-[[data-state=checked]]:bg-accent"
              >
                <RadioGroupItem value={m} id={`cafeteria-qr-meal-${m}`} />
                <span>{m}</span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>

        <fieldset className="space-y-2" disabled={submitting}>
          <legend className="text-xs font-medium leading-none">Floor</legend>
          <RadioGroup
            value={floor}
            onValueChange={(value) => setFloor(value as Floor)}
            className="grid grid-cols-2 gap-2"
          >
            {FLOORS.map((f) => (
              <Label
                key={f.value}
                htmlFor={`cafeteria-qr-floor-${f.value}`}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-xs font-normal transition-colors hover:bg-accent has-[[data-state=checked]]:border-foreground/40 has-[[data-state=checked]]:bg-accent"
              >
                <RadioGroupItem
                  value={f.value}
                  id={`cafeteria-qr-floor-${f.value}`}
                />
                <span>{f.label}</span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <AlertCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="leading-relaxed">{error}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          disabled={!formReady}
          className="w-full"
          variant="outline"
        >
          {submitting ? (
            <>
              <LoaderIcon className="h-4 w-4 animate-spin" aria-hidden />
              Generating QR…
            </>
          ) : (
            <>
              <QrCodeIcon className="h-4 w-4" aria-hidden />
              Generate QR
            </>
          )}
        </Button>

        <div className="space-y-2 rounded-md border border-dashed border-border/60 px-3 py-3">
          <div className="flex items-start gap-2">
            <InfinityIcon
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Permanent QR works any day / any meal — but only at the
              student&apos;s enrolled floor (gate scanner enforces this
              server-side from the student record, not from the QR payload).
              To force a different floor, use the meal QR form above.
            </p>
          </div>
          <Button
            type="button"
            disabled={!permanentReady}
            onClick={handleGeneratePermanent}
            className="w-full"
            variant="secondary"
          >
            {permSubmitting ? (
              <>
                <LoaderIcon className="h-4 w-4 animate-spin" aria-hidden />
                Generating permanent QR…
              </>
            ) : (
              <>
                <InfinityIcon className="h-4 w-4" aria-hidden />
                Generate Permanent QR
              </>
            )}
          </Button>
        </div>
      </form>

      <Dialog open={result !== null} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="sm:max-w-md">
          {result ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <QrCodeIcon className="h-4 w-4 text-muted-foreground" aria-hidden />
                  {result.mealName} • {result.facName}
                </DialogTitle>
                <DialogDescription>
                  Show this QR at the cafeteria gate. Generated fresh — not
                  stored or replayable.
                </DialogDescription>
              </DialogHeader>

              {result.enrolledFacNme &&
              result.enrolledFacNme.trim() !== "" &&
              result.enrolledFacNme.toLowerCase() !==
                result.facName.toLowerCase() ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300"
                >
                  <AlertCircleIcon
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden
                  />
                  <span className="leading-relaxed">
                    Floor override active. Student is enrolled at{" "}
                    <strong>{result.enrolledFacNme}</strong> but this QR is
                    minted for <strong>{result.facName}</strong>. Gate may
                    still reject if it cross-checks enrollment.
                  </span>
                </div>
              ) : null}

              <div className="flex flex-col items-center gap-4 py-2">
                <div className="rounded-lg border border-border/60 bg-white p-4">
                  {/* Visual + structural match to CAMU's portal QR:
                        level "L"  → ~7% error correction. CAMU empirically
                                     uses L too (verified by alignment-pattern
                                     count: 1 pattern in their QR = QR
                                     version 4-6, which only fits a 114-byte
                                     payload at level L). At level M we'd
                                     spill to version 7 (6 alignment patterns
                                     scattered around) — visually different
                                     from CAMU's single bottom-right one.
                        marginSize 4 → 4-module quiet zone per QR spec.
                        bgColor / fgColor → explicit white/black so theme
                                            inheritance and screenshot
                                            compositing don't break decoders.
                     Trade-off accepted: less camera-blur forgiveness vs L,
                     but cafeteria gates scan in clean indoor light. */}
                  <QRCodeSVG
                    value={result.qrCdId}
                    size={256}
                    level="L"
                    bgColor="#ffffff"
                    fgColor="#000000"
                    marginSize={4}
                    aria-label="Generated meal QR code"
                  />
                </div>
                <p className="font-mono text-[10px] tracking-wider uppercase text-muted-foreground text-center">
                  Day: {day}
                  {result.srvDte ? ` • Generated ${result.srvDte}` : ""}
                </p>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant={copied ? "default" : "outline"}
                  onClick={handleCopy}
                  className="flex items-center gap-2"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="h-4 w-4" aria-hidden />
                      Copied!
                    </>
                  ) : (
                    <>
                      <CopyIcon className="h-4 w-4" aria-hidden />
                      Copy QR string
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => handleDialogOpenChange(false)}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AdminCafeteriaQr;

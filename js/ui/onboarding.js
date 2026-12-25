// 3-Step First-Time Interactive Onboarding Coach on Stage 1 (zero dependencies, localStorage persisted)

export const ONBOARDING_STORAGE_KEY = "boheroes_onboarding_done";

const STEPS = [
  {
    step: 1,
    badge: "Step 1 of 3 · Grab Rear Unit",
    text: "Click any column to pick up its back-most idle unit (only rear units can move). Try clicking a column with a Crimson Guard!"
  },
  {
    step: 2,
    badge: "Step 2 of 3 · Match 3 to Form",
    text: "Click another column to drop it: 3 vertical matches lock an Attack, 3 horizontal raise a Wall. Tip: Right-click or long-press an idle unit to Dismiss!"
  },
  {
    step: 3,
    badge: "Step 3 of 3 · Launch Attack!",
    text: "Formation locked! Click Launch Attack! (or press Space) to fire your volley across the Battle Line."
  }
];

export function createOnboardingController() {
  let dismissed = false;
  let stepIndex = 0;
  try {
    dismissed = localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {}

  const $ = (id) => document.getElementById(id);

  function saveDone() {
    dismissed = true;
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {}
    render(null);
  }

  function render(ctx) {
    const bar = $("onboarding-coach");
    if (!bar) return;
    const show = Boolean(
      !dismissed
      && ctx
      && ctx.mode === "play"
      && ctx.activeStarterIndex === 0
      && !ctx.state?.outcome
      && stepIndex < STEPS.length
    );
    bar.classList.toggle("hidden", !show);
    if (!show) return;
    const cur = STEPS[stepIndex];
    if ($("onboarding-badge")) $("onboarding-badge").textContent = cur.badge;
    if ($("onboarding-text")) $("onboarding-text").textContent = cur.text;
  }

  return {
    isDone: () => dismissed,
    reset() {
      dismissed = false;
      stepIndex = 0;
      try {
        localStorage.removeItem(ONBOARDING_STORAGE_KEY);
      } catch {}
    },
    dismiss: saveDone,
    onUnitSelected(ctx) {
      if (!dismissed && ctx.activeStarterIndex === 0 && stepIndex === 0) {
        stepIndex = 1;
        render(ctx);
      }
    },
    onFormationFormed(ctx) {
      if (!dismissed && ctx.activeStarterIndex === 0 && stepIndex < 2) {
        stepIndex = 2;
        render(ctx);
      }
    },
    onVolleyLaunched(ctx) {
      if (!dismissed && ctx.activeStarterIndex === 0) {
        saveDone();
      }
    },
    sync(ctx) {
      if (!dismissed && ctx.activeStarterIndex === 0 && ctx.state) {
        // Auto-sync step if player already formed an attack on Stage 1
        const hasAttack = ctx.state.player?.some((row) => row.some((u) => u?.state === "attack"));
        if (hasAttack && stepIndex < 2) stepIndex = 2;
      }
      render(ctx);
    }
  };
}

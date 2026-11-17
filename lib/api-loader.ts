const SHOW_DELAY_MS = 220;
const FINISH_IDLE_MS = 400;

type Handlers = {
  onPendingChange?: (pending: boolean) => void;
};

let pending = 0;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let finishIdleTimer: ReturnType<typeof setTimeout> | null = null;
let visible = false;
let firstVisitLoaderEnabled = true;
let handlers: Handlers = {};

function emit() {
  handlers.onPendingChange?.(visible);
}

function markFirstVisitLoaderDone() {
  firstVisitLoaderEnabled = false;
  if (showTimer !== null) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (finishIdleTimer !== null) {
    clearTimeout(finishIdleTimer);
    finishIdleTimer = null;
  }
  if (visible) {
    visible = false;
    emit();
  }
}

function scheduleFirstVisitComplete() {
  if (!firstVisitLoaderEnabled) return;
  if (finishIdleTimer !== null) clearTimeout(finishIdleTimer);
  finishIdleTimer = setTimeout(() => {
    finishIdleTimer = null;
    if (pending > 0) return;
    markFirstVisitLoaderDone();
  }, FINISH_IDLE_MS);
}

function refreshVisible() {
  if (!firstVisitLoaderEnabled) return;

  if (pending > 0 && !visible) {
    if (showTimer === null) {
      showTimer = setTimeout(() => {
        showTimer = null;
        if (pending > 0) {
          visible = true;
          emit();
        }
      }, SHOW_DELAY_MS);
    }
  } else if (pending === 0) {
    if (showTimer !== null) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (visible) {
      visible = false;
      emit();
    }
    scheduleFirstVisitComplete();
  }
}

export function setApiLoaderHandlers(next: Handlers) {
  handlers = next;
  emit();
}

export function getApiLoaderVisible() {
  return firstVisitLoaderEnabled && visible;
}

export function trackApiLoaderStart() {
  if (!firstVisitLoaderEnabled) return;
  pending += 1;
  refreshVisible();
}

export function trackApiLoaderEnd() {
  if (!firstVisitLoaderEnabled) {
    pending = Math.max(0, pending - 1);
    return;
  }
  pending = Math.max(0, pending - 1);
  refreshVisible();
}
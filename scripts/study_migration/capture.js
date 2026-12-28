// Saves this browser profile's Study progress to a file. Changes nothing.
// Paste into the console of a page that runs none of the site's code, so the
// site's sync cannot replace progress before it is read (README.md).
// Reads only the names below: the same storage holds the sign-in's token.
;(() => {
  const PAGES = {
    dossier: "ae_dossier_v1",
    decsprint: "ae-dec-sprint-v1",
    leave: "ess-leave-sprint-v1",
    phase2: "phase2_tracker_v1",
    sde2: "sde2_tracker_v1",
    studyplan: "ae-study-plan-v1",
    superjava: "superjava_tracker_v1",
    sysdesign: "sd_sprint_progress",
    vd: "sde2-prep-v1",
  }
  const capture = {
    format: "frostos-study-capture",
    version: 1,
    origin: location.origin,
    takenAt: new Date().toISOString(),
    timer: localStorage.getItem("ess-leave-timer"),
    pages: {},
    syncedWith: {},
  }
  for (const [page, key] of Object.entries(PAGES)) {
    capture.pages[page] = localStorage.getItem(key)
    capture.syncedWith[page] = localStorage.getItem(`ess-synced:${page}`)
  }
  const link = document.createElement("a")
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(capture, null, 2)], { type: "application/json" })
  )
  link.download = `study-capture-${capture.takenAt.replace(/[:.]/g, "-")}.json`
  link.click()
  return Object.entries(capture.pages).map(
    ([page, saved]) => `${page}: ${saved === null ? "nothing saved" : "captured"}`
  )
})()

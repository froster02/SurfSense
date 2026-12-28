import { useMutation, useQueryClient } from "@tanstack/react-query"

import { settingsQuery } from "./api"

/** One switch's change. It is pending until the settings were read again. */
export function useSettingChange(save: (on: boolean) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    // Also after a failure: what holds then is for the backend to say.
    onSettled: () =>
      client.invalidateQueries({ queryKey: settingsQuery.queryKey }),
  })
}

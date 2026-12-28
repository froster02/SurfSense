import { useQuery } from "@tanstack/react-query"

import { IN_CONTAINER } from "@/app/in-container"

import { getAccessState } from "./api"

export const ACCESS_STATE = ["access-state"]

/** Whether this is FrostOS, where one GitHub account signs in and a browser may keep a copy. */
export function useGitHubSignIn(): boolean {
  const { data } = useQuery({
    queryKey: ACCESS_STATE,
    queryFn: getAccessState,
    enabled: IN_CONTAINER,
  })
  return data?.github === true
}

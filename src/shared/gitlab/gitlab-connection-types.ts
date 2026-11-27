// A GitLab server this computer is signed in to with a personal access token, and whom it acts as.
// Identity comes from `GET <baseUrl>/api/v4/user` at connect time; the token never leaves the host.

/** One connected GitLab server, without its token. */
export type GitLabAccountView = {
  /** The server's root URL, no trailing slash, e.g. https://git2.fptshop.com.vn */
  baseUrl: string
  userId: number
  username: string
  name?: string
  avatarUrl?: string
}

export type GitLabConnectionStatus = {
  connected: boolean
  accounts: readonly GitLabAccountView[]
}

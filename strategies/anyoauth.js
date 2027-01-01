/**
 * OAuth2 Strategy for AnyOAuth (PKCE S256).
 */

import { Strategy, InternalOAuthError } from "passport-oauth2"

const ALLOWED_PROVIDERS = ["google", "github", "email"]

export class AnyOAuthStrategy extends Strategy {
  constructor(options, verify) {
    const provider = ALLOWED_PROVIDERS.includes(options.provider) ? options.provider : "google"
    super({
      authorizationURL: options.authorizationURL || "https://api.anyoauth.com/authorize",
      tokenURL: options.tokenURL || "https://api.anyoauth.com/v1/token",
      clientID: options.clientID || options.clientId,
      clientSecret: options.clientSecret,
      callbackURL: options.callbackURL,
      scope: options.scope || "profile",
      scopeSeparator: " ",
      pkce: "S256",
      state: true,
      sessionKey: options.sessionKey,
      passReqToCallback: options.passReqToCallback,
    }, verify)
    this.name = "anyoauth"
    this._userProfileURL = options.userProfileURL || "https://api.anyoauth.com/v1/profile"
    this._provider = provider
  }

  authorizationParams(options) {
    return { provider: options.provider || this._provider }
  }

  userProfile(accessToken, done) {
    this._oauth2.get(this._userProfileURL, accessToken, (err, body) => {
      if (err) {
        return done(new InternalOAuthError("failed to fetch user profile", err))
      }
      let json
      try {
        json = JSON.parse(body)
      } catch (error) {
        return done(error)
      }
      if (!json || typeof json.subject !== "string" || json.subject.trim() === "") {
        return done(new Error("AnyOAuth profile is missing subject"))
      }
      const email = typeof json.email === "string" && json.email !== "" ? json.email : undefined
      const username = typeof json.username === "string" && json.username !== "" ? json.username : undefined
      const name = typeof json.name === "string" && json.name !== "" ? json.name : undefined
      const avatarUrl = typeof json.avatarUrl === "string" && json.avatarUrl !== "" ? json.avatarUrl : undefined
      done(null, {
        provider: providerOrDefault(json.provider, this._provider),
        id: json.subject,
        displayName: name || username || email || json.subject,
        username,
        email,
        emails: email ? [{ value: email, verified: Boolean(json.emailVerified) }] : [],
        photos: avatarUrl ? [{ value: avatarUrl }] : [],
        _json: json,
      })
    })
  }
}

function providerOrDefault(value, fallback) {
  return typeof value === "string" && value !== "" ? value : fallback
}

export default (options, provider, callback) => new AnyOAuthStrategy(options, (req, accessToken, refreshToken, params, profile, done) => {
  callback(req, accessToken, refreshToken, {
    id: profile.id,
    name: profile.displayName,
    username: profile.username,
    email: profile.email,
    provider: provider.id,
  }, done)
})

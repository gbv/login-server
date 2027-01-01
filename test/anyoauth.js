import { expect } from "chai"
import anyoauthFactory, { AnyOAuthStrategy } from "../strategies/anyoauth.js"

const verify = (req, accessToken, refreshToken, profile, done) => done(null, profile)

function createStrategy(options = {}) {
  return new AnyOAuthStrategy({
    clientID: "cid",
    clientSecret: "csecret",
    callbackURL: "https://login.example.com/login/anyoauth/return",
    passReqToCallback: true,
    ...options,
  }, verify)
}

describe("AnyOAuth strategy", () => {

  it("configures OAuth2 endpoints, scope and PKCE", () => {
    const strategy = createStrategy()
    expect(strategy).to.be.an.instanceof(AnyOAuthStrategy)
    expect(strategy._oauth2._authorizeUrl).to.equal("https://api.anyoauth.com/authorize")
    expect(strategy._oauth2._accessTokenUrl).to.equal("https://api.anyoauth.com/v1/token")
    expect(strategy._pkceMethod).to.equal("S256")
    expect(strategy._scope).to.equal("profile")
  })

  it("defaults the upstream provider to google and allows overrides", () => {
    expect(createStrategy().authorizationParams({})).to.deep.equal({ provider: "google" })
    expect(createStrategy({ provider: "github" }).authorizationParams({})).to.deep.equal({ provider: "github" })
    expect(createStrategy({ provider: "email" }).authorizationParams({})).to.deep.equal({ provider: "email" })
    expect(createStrategy({ provider: "invalid" }).authorizationParams({})).to.deep.equal({ provider: "google" })
  })

  it("redirects with PKCE S256, state and provider parameters", done => {
    const strategy = createStrategy({ provider: "github" })
    const req = { query: {}, headers: {}, session: {} }
    strategy.redirect = location => {
      const url = new URL(location)
      expect(url.origin + url.pathname).to.equal("https://api.anyoauth.com/authorize")
      expect(url.searchParams.get("response_type")).to.equal("code")
      expect(url.searchParams.get("client_id")).to.equal("cid")
      expect(url.searchParams.get("redirect_uri")).to.equal("https://login.example.com/login/anyoauth/return")
      expect(url.searchParams.get("scope")).to.equal("profile")
      expect(url.searchParams.get("provider")).to.equal("github")
      expect(url.searchParams.get("code_challenge_method")).to.equal("S256")
      expect(url.searchParams.get("code_challenge")).to.have.length.greaterThan(0)
      expect(url.searchParams.get("state")).to.have.length.greaterThan(0)
      done()
    }
    strategy.authenticate(req)
  })

  it("maps the AnyOAuth profile", done => {
    const strategy = createStrategy()
    strategy._oauth2.get = (url, token, cb) => {
      expect(url).to.equal("https://api.anyoauth.com/v1/profile")
      expect(token).to.equal("access-token")
      cb(null, JSON.stringify({
        subject: "sub_123",
        name: "Ada Lovelace",
        username: "ada",
        email: "ada@example.com",
        emailVerified: true,
        avatarUrl: "https://example.com/ada.png",
        provider: "github",
      }))
    }
    strategy.userProfile("access-token", (err, profile) => {
      expect(err).to.be.null
      expect(profile.id).to.equal("sub_123")
      expect(profile.displayName).to.equal("Ada Lovelace")
      expect(profile.username).to.equal("ada")
      expect(profile.email).to.equal("ada@example.com")
      expect(profile.provider).to.equal("github")
      expect(profile.emails).to.deep.equal([{ value: "ada@example.com", verified: true }])
      expect(profile.photos).to.deep.equal([{ value: "https://example.com/ada.png" }])
      done()
    })
  })

  it("falls back to username, email and subject when optional fields are missing", done => {
    const strategy = createStrategy()
    strategy._oauth2.get = (url, token, cb) => cb(null, JSON.stringify({
      subject: "sub_456",
      username: "grace",
    }))
    strategy.userProfile("access-token", (err, profile) => {
      expect(err).to.be.null
      expect(profile.displayName).to.equal("grace")
      expect(profile.email).to.be.undefined
      expect(profile.emails).to.deep.equal([])
      expect(profile.provider).to.equal("google")
      done()
    })
  })

  it("rejects profiles without a subject", done => {
    const strategy = createStrategy()
    strategy._oauth2.get = (url, token, cb) => cb(null, JSON.stringify({ email: "x@example.com" }))
    strategy.userProfile("access-token", err => {
      expect(err).to.be.an("error")
      expect(err.message).to.include("subject")
      done()
    })
  })

  it("wraps profile request errors", done => {
    const strategy = createStrategy()
    strategy._oauth2.get = (url, token, cb) => cb(new Error("network down"))
    strategy.userProfile("access-token", err => {
      expect(err).to.be.ok
      expect(err.message).to.include("failed to fetch user profile")
      done()
    })
  })

  it("passes the mapped profile to the login-server callback", done => {
    const strategy = anyoauthFactory({ clientID: "cid", clientSecret: "csecret", callbackURL: "https://login.example.com/login/anyoauth/return", passReqToCallback: true }, { id: "anyoauth" }, (req, token, refreshToken, profile, cb) => {
      expect(token).to.equal("access-token")
      expect(profile).to.deep.equal({
        id: "sub_123",
        name: "Ada Lovelace",
        username: "ada",
        email: "ada@example.com",
        provider: "anyoauth",
      })
      cb(null, profile)
    })
    strategy._verify({}, "access-token", null, {}, {
      id: "sub_123",
      displayName: "Ada Lovelace",
      username: "ada",
      email: "ada@example.com",
    }, (err, profile) => {
      expect(err).to.be.null
      expect(profile.provider).to.equal("anyoauth")
      done()
    })
  })

})

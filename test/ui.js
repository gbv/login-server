import { expect } from "chai"
import request from "supertest"
import { app } from "../server.js"

describe("GET HTML pages", () => {

  for (let path of ["/login", "/sessions", "/help", "/api"]) {
    it(`should return a HTTP page at ${path}`, done => {
      request(app)
        .get(path)
        .expect(res => {
          expect(res.header["content-type"].startsWith("text/html")).to.be.true
        })
        .expect(200, done)
    })
  }

  it("should redirect to /login at /", done => {
    request(app)
      .get("/")
      .expect(res => {
        expect(res.header.location.endsWith("/login")).to.be.true
      })
      .expect(302, done)
  })
})

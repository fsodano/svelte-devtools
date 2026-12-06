#!/usr/bin/env node
// Publish one tarball. When the registry asks for two-factor authentication,
// open the npm page in the browser, wait for the passkey ceremony, and retry
// with the one-time token. Works without a terminal, so a wrapper script can
// call it. The browser still needs a person to touch the passkey: that is the
// point of the second factor.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'

const REGISTRY = 'https://registry.npmjs.org/'
const [tarball, ...extra] = process.argv.slice(2)

if (!tarball) {
  process.stderr.write('Usage: node npm-publish-passkey.mjs <tarball> [npm publish flags]\n')
  process.exit(2)
}

function npmrcToken () {
  try {
    const text = readFileSync(`${homedir()}/.npmrc`, 'utf8')
    return text.match(/\/\/registry\.npmjs\.org\/:_authToken=(.+)/)?.[1]?.trim() ?? null
  } catch {
    return null
  }
}

function publish (flags) {
  return spawnSync('npm', ['publish', tarball, ...flags, '--json'], { encoding: 'utf8' })
}

function parseChallenge (text) {
  const authUrl = text.match(/"authUrl":\s*"([^"]+)"/)?.[1]
  const doneUrl = text.match(/"doneUrl":\s*"([^"]+)"/)?.[1]
  return authUrl && doneUrl ? { authUrl, doneUrl } : null
}

function openBrowser (url) {
  const [command, args] =
    platform() === 'darwin' ? ['open', [url]]
      : platform() === 'win32' ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
  spawnSync(command, args, { stdio: 'ignore' })
}

async function waitForToken (doneUrl) {
  const token = npmrcToken()
  const deadline = Date.now() + 5 * 60 * 1000
  while (Date.now() < deadline) {
    let response = await fetch(doneUrl, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    })
    if (response.status === 401 || response.status === 403) {
      response = await fetch(doneUrl, { cache: 'no-store' })
    }
    if (response.status === 200) {
      const body = await response.json()
      if (body.token) return body.token
      throw new Error(`The registry answered 200 without a token: ${JSON.stringify(body)}`)
    }
    if (response.status !== 202) {
      throw new Error(`Waiting for the passkey failed with ${response.status}: ${(await response.text()).slice(0, 300)}`)
    }
    const retryAfter = Math.max(Number(response.headers.get('retry-after') || 1) * 1000, 1000)
    await new Promise((resolve) => setTimeout(resolve, retryAfter))
  }
  throw new Error('Timed out after 5 minutes waiting for the passkey.')
}

const first = publish(extra)
if (first.status === 0) process.exit(0)

let output = `${first.stdout || ''}${first.stderr || ''}`
let challenge = parseChallenge(output)
if (!challenge) {
  process.stderr.write(output)
  process.exit(first.status || 1)
}

process.stderr.write(`Two-factor authentication is required for ${tarball}.\n`)
process.stderr.write('A browser page is opening. Authenticate with your passkey.\n')
process.stderr.write(`If the page does not open, visit:\n  ${challenge.authUrl}\n`)
openBrowser(challenge.authUrl)

let otp
for (let attempt = 1; ; attempt++) {
  try {
    otp = await waitForToken(challenge.doneUrl)
    break
  } catch (error) {
    // A challenge can expire or be invalidated. Ask the registry for a new
    // one instead of failing the release.
    if (attempt >= 3 || !/\((403|410)\)/.test(error.message)) throw error
    process.stderr.write(`The challenge expired (${error.message}). Starting a new one.\n`)
    const retry = publish(extra)
    output = `${retry.stdout || ''}${retry.stderr || ''}`
    challenge = parseChallenge(output)
    if (!challenge) {
      process.stderr.write(output)
      process.exit(retry.status || 1)
    }
    process.stderr.write(`If the page does not open, visit:\n  ${challenge.authUrl}\n`)
    openBrowser(challenge.authUrl)
  }
}
process.stderr.write('Passkey accepted. Publishing.\n')

const second = publish([...extra, '--otp', otp])
if (second.status !== 0) process.stderr.write(`${second.stdout || ''}${second.stderr || ''}`)
process.exit(second.status || 0)

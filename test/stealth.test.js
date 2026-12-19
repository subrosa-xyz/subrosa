import test from 'node:test'
import assert from 'node:assert/strict'
import * as sdk from '@scopelift/stealth-address-sdk'
import { privateKeyToAccount } from 'viem/accounts'
import { randomKeys, makeStealth, isMine, stealthKey, parseMeta, keysFromSignature, privToAddress } from '../src/js/stealth.js'

test('the recipient, and only the recipient, finds and unlocks the payment', () => {
  for (let i = 0; i < 40; i++) {
    const me = randomKeys(), other = randomKeys(), pay = makeStealth(me.meta)
    assert.ok(isMine(pay, me.viewKey, me.spendPub))
    assert.ok(!isMine(pay, other.viewKey, other.spendPub))
    const k = stealthKey(pay.ephemeralPub, me.viewKey, me.spendKey)
    assert.equal(privateKeyToAccount(k).address, pay.address)
    assert.equal(privToAddress(k), pay.address)
  }
})
test('matches the ERC-5564 reference SDK in both directions', () => {
  for (let i = 0; i < 20; i++) {
    const me = randomKeys()
    const ours = makeStealth(me.meta)
    assert.ok(sdk.checkStealthAddress({ ephemeralPublicKey: ours.ephemeralPub, schemeId: 1, spendingPublicKey: me.spendPub, userStealthAddress: ours.address, viewingPrivateKey: me.viewKey, viewTag: ours.viewTag }))
    const theirs = sdk.generateStealthAddress({ stealthMetaAddressURI: 'st:eth:0x' + me.spendPub.slice(2) + me.viewPub.slice(2), schemeId: 1 })
    const ann = { address: theirs.stealthAddress, ephemeralPub: theirs.ephemeralPublicKey, viewTag: theirs.viewTag }
    assert.ok(isMine(ann, me.viewKey, me.spendPub))
    const k = sdk.computeStealthKey({ ephemeralPublicKey: ann.ephemeralPub, schemeId: 1, spendingPrivateKey: me.spendKey, viewingPrivateKey: me.viewKey })
    assert.equal(BigInt(k), BigInt(stealthKey(ann.ephemeralPub, me.viewKey, me.spendKey)))
  }
})
test('signature keys are stable whatever v the wallet returns', async () => {
  const s = await privateKeyToAccount(randomKeys().spendKey).signMessage({ message: 'x' })
  const a = keysFromSignature(s), b = keysFromSignature(s.slice(0, -2) + '00')
  assert.deepEqual(a, b); assert.notEqual(a.spendKey, a.viewKey)
  assert.throws(() => keysFromSignature(s + '00'))
})
test('bad input is refused', () => {
  assert.throws(() => parseMeta('0x1234')); assert.throws(() => parseMeta('st:eth:0x' + '02' + 'ff'.repeat(32) + '02' + 'ff'.repeat(32)))
  const me = randomKeys()
  assert.equal(isMine({ address: '0x' + '0'.repeat(40), ephemeralPub: '0xdead', viewTag: '0x00' }, me.viewKey, me.spendPub), false)
})

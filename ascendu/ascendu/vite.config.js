import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync, existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parse } from '@babel/parser'
import { fileURLToPath } from 'node:url'

const LOCAL_HTTPS_KEY_URL = new URL('./.cert/localhost-key.pem', import.meta.url)
const LOCAL_HTTPS_CERT_URL = new URL('./.cert/localhost-cert.pem', import.meta.url)
const LOCAL_HTTPS = process.env.VERCEL !== '1' && existsSync(LOCAL_HTTPS_KEY_URL) && existsSync(LOCAL_HTTPS_CERT_URL)
  ? {
      key: readFileSync(LOCAL_HTTPS_KEY_URL),
      cert: readFileSync(LOCAL_HTTPS_CERT_URL),
    }
  : undefined

const ENHANCEMENT_PRICING_REPLACEMENTS = [
  ['25% / 50% / 100%', '15% / 30% / 60%'],
  ['fully maxing a tree costs about as much as buying it once more', 'fully maxing a tree costs just over the skin price instead of nearly twice'],
  ['(100-coin base → 20/50/100)', '(100-coin base → 20/30/60)'],
  ['const mult = [0.25, 0.5, 1.0][tier-1] || 0;', 'const mult = [0.15, 0.3, 0.6][tier-1] || 0;'],
]

// Historical build-time patches are retained as migration documentation only.
// Lumora now owns the reward implementation directly in App.jsx and the pure
// rewardRotation module, so rebuilding must validate that source instead of
// rewriting it into a second, different prize policy.
const LEGACY_WEEKLY_REWARD_REPLACEMENTS = [
  [
    '{ place:"2nd", medal:"🥈", type:"coins", coins:WEEKLY_PODIUM_REWARDS[1] },',
    '{ place:"2nd", medal:"🥈", type:"decoration", coins:0 },',
  ],
  [
    '{ place:"3rd", medal:"🥉", type:"coins", coins:WEEKLY_PODIUM_REWARDS[2] },',
    '{ place:"3rd", medal:"🥉", type:"coins", coins:100 },',
  ],
  [
    'return available[stableRewardHash(`${weekKey}|${username}`)%available.length];\n};',
    [
      'return available[stableRewardHash(`${weekKey}|${username}`)%available.length];',
      '};',
      'const pickWeeklyDecoration = (weekKey,username,ownedDecorations=[]) => {',
      '  const owned=new Set(Array.isArray(ownedDecorations)?ownedDecorations:[]);',
      '  const available=DECORATIONS.filter(d=>!owned.has(d.id));',
      '  if(!available.length) return null;',
      '  return available[stableRewardHash(`${weekKey}|${username}|decoration`)%available.length];',
      '};',
    ].join('\n'),
  ],
  [
    'const ownedSkins = Array.isArray(prefs.ownedSkins) && prefs.ownedSkins.length ? prefs.ownedSkins : ["default"];',
    [
      'const ownedSkins = Array.isArray(prefs.ownedSkins) && prefs.ownedSkins.length ? prefs.ownedSkins : ["default"];',
      '      const ownedDecorations = Array.isArray(prefs.decorations) ? prefs.decorations : [];',
    ].join('\n'),
  ],
  [
    'existing===true || existing.rewardType==="coins" || existing.rewardType==="skin" ||',
    'existing===true || existing.rewardType==="coins" || existing.rewardType==="skin" || existing.rewardType==="decoration" ||',
  ],
  [
    'Number(existing.reward)>0 || !!existing.skinId',
    'Number(existing.reward)>0 || !!existing.skinId || !!existing.decorationId',
  ],
  [
    'coinBalance:typeof prefs.coins==="number"?prefs.coins:0,\n        ownedSkins,',
    'coinBalance:typeof prefs.coins==="number"?prefs.coins:0,\n        ownedSkins,\n        decorations:ownedDecorations,',
  ],
  [
    'let skinFallback = false;',
    'let skinFallback = false;\n      let decoration = null;\n      let decorationFallback = false;',
  ],
  [
    [
      '      if(rewardMode==="skin" && rank===0){',
      '        skin = pickWeeklySkin(weekKey,username,ownedSkins);',
      '        if(skin) reward=0;',
      '        else skinFallback=true;',
      '      }',
      '',
      '      const claimData = {',
    ].join('\n'),
    [
      '      if(rewardMode==="skin" && rank===0){',
      '        skin = pickWeeklySkin(weekKey,username,ownedSkins);',
      '        if(skin) reward=0;',
      '        else skinFallback=true;',
      '      }',
      '',
      '      // Second place always receives one deterministic random unowned',
      '      // garden decoration. If every decoration is owned, keep the former',
      '      // 150-coin second-place value as a fair fallback.',
      '      if(rank===1){',
      '        decoration = pickWeeklyDecoration(weekKey,username,ownedDecorations);',
      '        if(decoration) reward=0;',
      '        else decorationFallback=true;',
      '      }',
      '',
      '      const claimData = {',
    ].join('\n'),
  ],
  [
    'rewardType:skin?"skin":reward>0?"coins":"none",',
    'rewardType:skin?"skin":decoration?"decoration":reward>0?"coins":"none",',
  ],
  [
    'skinId:skin?.id||null, skinName:skin?.name||null,\n        skinFallback,',
    'skinId:skin?.id||null, skinName:skin?.name||null,\n        decorationId:decoration?.id||null, decorationName:decoration?.name||null,\n        skinFallback, decorationFallback,',
  ],
  [
    'tx.set(prefsRef, { ownedSkins:nextOwned }, { merge:true });\n      } else if(reward>0){',
    [
      'tx.set(prefsRef, { ownedSkins:nextOwned }, { merge:true });',
      '      } else if(decoration){',
      '        const nextDecorations=[...new Set([...ownedDecorations,decoration.id])];',
      '        tx.set(prefsRef, { decorations:nextDecorations }, { merge:true });',
      '      } else if(reward>0){',
    ].join('\n'),
  ],
  [
    'skinId:skin?.id||null, skinName:skin?.name||null, skinFallback,',
    'skinId:skin?.id||null, skinName:skin?.name||null,\n        decorationId:decoration?.id||null, decorationName:decoration?.name||null,\n        skinFallback, decorationFallback,',
  ],
  [
    'coinBalance:skin ? (typeof prefs.coins==="number"?prefs.coins:0) : (typeof prefs.coins==="number"?prefs.coins:0)+reward,',
    'coinBalance:(skin||decoration) ? (typeof prefs.coins==="number"?prefs.coins:0) : (typeof prefs.coins==="number"?prefs.coins:0)+reward,',
  ],
  [
    'ownedSkins:skin ? [...new Set([...ownedSkins,skin.id])] : ownedSkins,',
    'ownedSkins:skin ? [...new Set([...ownedSkins,skin.id])] : ownedSkins,\n        decorations:decoration ? [...new Set([...ownedDecorations,decoration.id])] : ownedDecorations,',
  ],
  [
    'if(Array.isArray(r.ownedSkins)){\n          setOwnedSkins(r.ownedSkins);lsSet("studygrove_owned_skins",r.ownedSkins);\n        }',
    [
      'if(Array.isArray(r.ownedSkins)){',
      '          setOwnedSkins(r.ownedSkins);lsSet("studygrove_owned_skins",r.ownedSkins);',
      '        }',
      '        if(Array.isArray(r.decorations)){',
      '          setDecorations(r.decorations);lsSet(LS_DECOR,r.decorations);',
      '        }',
    ].join('\n'),
  ],
  [
    'if(!r.alreadyClaimed && (r.reward>0 || r.skinId)){',
    'if(!r.alreadyClaimed && (r.reward>0 || r.skinId || r.decorationId)){',
  ],
  [
    [
      '          if(r.skinId){',
      '            showToast(`🥇 Last week\'s #1 prize: ${r.skinName||"Mystery"} skin unlocked`);',
      '          } else {',
      '            showToast(`${r.rank===1?"🥇":r.rank===2?"🥈":"🥉"} Last week\'s #${r.rank}: +${r.reward} coins${r.skinFallback?" (all skins owned)":""}`);',
      '          }',
    ].join('\n'),
    [
      '          if(r.skinId){',
      '            showToast(`🥇 Last week\'s #1 prize: ${r.skinName||"Mystery"} skin unlocked`);',
      '          } else if(r.decorationId){',
      '            showToast(`🥈 Last week\'s #2 prize: ${r.decorationName||"Mystery"} decoration unlocked`);',
      '          } else {',
      '            const fallbackNote=r.skinFallback?" (all skins owned)":r.decorationFallback?" (all decorations owned)":"";',
      '            showToast(`${r.rank===1?"🥇":r.rank===2?"🥈":"🥉"} Last week\'s #${r.rank}: +${r.reward} coins${fallbackNote}`);',
      '          }',
    ].join('\n'),
  ],
  [
    'style={{...S.rewardPrize,...(prize.type==="skin"?S.rewardPrizeSkin:{})}}',
    'style={{...S.rewardPrize,...(["skin","decoration"].includes(prize.type)?S.rewardPrizeSkin:{})}}',
  ],
  [
    'style={prize.type==="skin"?S.rewardSkin:S.rewardCoins}',
    'style={["skin","decoration"].includes(prize.type)?S.rewardSkin:S.rewardCoins}',
  ],
  [
    '{prize.type==="skin"?"🎁 Random skin":`+${prize.coins} 🪙`}',
    '{prize.type==="skin"?"🎁 Random skin":prize.type==="decoration"?"🎁 Random decor":`+${prize.coins} 🪙`}',
  ],
  [
    '? "First place receives a random unowned shop skin. If every skin is owned, the prize becomes 300 coins."\n            : "This week all top-three places receive coins."',
    '? "First place receives a random unowned shop skin, second receives a random unowned decoration, and third receives 100 coins. Full collections fall back to coins."\n            : "First place receives 300 coins, second receives a random unowned decoration, and third receives 100 coins. If every decoration is owned, second receives 150 coins."',
  ],
  [
    'Group boards do not award coins or skins.',
    'Group boards do not award coins, skins or decorations.',
  ],
]

const WEEKLY_REWARD_INVARIANTS = [
  'return launchCall("claimLaunchGroupReward");',
  'const getWeeklyRewardPlan = date => {',
]

function applySourceReplacements(code, replacements, groupName) {
  let nextCode = code
  for (const [current, replacement] of replacements) {
    if (!nextCode.includes(current)) {
      throw new Error(`StudyGrove ${groupName} source changed: missing ${current}`)
    }
    nextCode = nextCode.replace(current, replacement)
  }
  return nextCode
}

function assertSourceInvariants(code, invariants, groupName) {
  for (const invariant of invariants) {
    if (!code.includes(invariant)) {
      throw new Error(`StudyGrove ${groupName} source changed: missing ${invariant}`)
    }
  }
  return code
}

function studyGroveSourcePatches() {
  return {
    name: 'studygrove-source-patches',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]src[\\/]App\.jsx$/.test(id)) return null

      // Git may materialise App.jsx with CRLF on Windows. The guarded source
      // patches intentionally use LF snippets, so normalise only the in-memory
      // transform input rather than rewriting the checked-in source file.
      let nextCode = code.replace(/\r\n/g, '\n')
      nextCode = applySourceReplacements(nextCode, ENHANCEMENT_PRICING_REPLACEMENTS, 'enhancement pricing')
      nextCode = assertSourceInvariants(nextCode, WEEKLY_REWARD_INVARIANTS, 'weekly rewards')
      return { code: nextCode, map: null }
    },
  }
}

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_ROOT = path.join(PROJECT_ROOT, 'public')

function copyReleaseAssets() {
  return {
    name: 'lumora-release-assets',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const sourceDir = realpathSync(PUBLIC_ROOT)
      const unusedImages = path.join(sourceDir, 'Unused images')
      cpSync(sourceDir, dir, { recursive: true, filter: source => source !== unusedImages })
      const shell = [
        '/', '/index.html', '/apple-touch-icon.png', '/manifest.json', '/favicon-32.png', '/favicon-48.png', ...Object.keys(bundle).filter(name=>name.startsWith('assets/')).map(name=>'/'+name),
        '/Logo/Lumora default logo.png', '/backgrounds/study-corner-mobile.webp',
        '/Images/Lumora Scholar Woman (1) - First Day.webp', '/Images/Lumora Scholar Man (1) - First Day.webp',
        ...['sounds','mascot'].flatMap(folder=>readdirSync(path.join(sourceDir,folder))
          .filter(name=>/\.(webp|mp3|wav)$/.test(name)).map(name=>'/'+folder+'/'+name)),
      ]
      const worker = readFileSync(path.join(PROJECT_ROOT,'src/offlineWorker.js'),'utf8')
      const fingerprint = createHash('sha256').update(worker).update(JSON.stringify(shell))
      for (const asset of shell) {
        if (asset !== '/' && !asset.startsWith('/assets/')) fingerprint.update(readFileSync(path.join(dir,asset)))
      }
      const buildId = fingerprint.digest('hex').slice(0, 16)
      writeFileSync(path.join(dir,'offline.js'), 'self.buildId='+JSON.stringify(buildId)+';self.shell='+JSON.stringify(shell)+';\n'+worker)
      const publisher = process.env.LUMORA_ADMOB_PUBLISHER_ID?.trim()
      if (publisher) {
        if (!/^pub-\d{16}$/.test(publisher) || publisher === 'pub-3940256099942544') throw new Error('Set the actual AdMob publisher ID for app-ads.txt.')
        writeFileSync(path.join(dir, 'app-ads.txt'), 'google.com, ' + publisher + ', DIRECT, f08c47fec0942fa0\n')
      }
    },
  }
}
const EMOJI_SOURCE_PATTERN = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}]/u
const EMOJI_SEGMENTER = new Intl.Segmenter('en', { granularity: 'grapheme' })
const EMOJI_UI_SYMBOLS = new Set(['〰', '↔', '↩', '⏸', '▶', '☀', '✉'])
const NON_IMAGE_TEXT_TAGS = new Set(['svg', 'option', 'textarea', 'script', 'style'])
// Public image URLs use forward slashes. A backslash here denotes a source escape.
const PUBLIC_IMAGE_REFERENCE_PATTERN = /\/[^\\"'`)\r\n]+?\.(?:png|webp|jpe?g|gif|svg|avif)(?:[?#][^"'`)\r\n]*)?/gi

function collectSourceFiles(directory, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) collectSourceFiles(absolutePath, files)
    else if (/\.(?:[cm]?[jt]sx?|css|html)$/i.test(entry.name) && !/\.bak$/i.test(entry.name)) files.push(absolutePath)
  }
  return files
}

function publicImageIntegrityPlugin() {
  return {
    name: 'lumora-public-image-integrity',
    enforce: 'pre',
    buildStart() {
      const issues = new Set()
      for (const sourcePath of collectSourceFiles(path.join(PROJECT_ROOT, 'src'))) {
        const source = readFileSync(sourcePath, 'utf8')
        for (const match of source.matchAll(PUBLIC_IMAGE_REFERENCE_PATTERN)) {
          const reference = match[0].split(/[?#]/, 1)[0]
          if (reference.includes('${')) continue
          let relativePath
          try {
            relativePath = decodeURIComponent(reference.replace(/^\/+/, ''))
          } catch {
            issues.add(`${path.relative(PROJECT_ROOT, sourcePath)} → invalid image URL ${reference}`)
            continue
          }
          const assetPath = path.resolve(PUBLIC_ROOT, relativePath)
          if (assetPath !== PUBLIC_ROOT && !assetPath.startsWith(`${PUBLIC_ROOT}${path.sep}`)) continue
          if (!existsSync(assetPath)) {
            issues.add(`${path.relative(PROJECT_ROOT, sourcePath)} → missing ${reference}`)
          } else if (!statSync(assetPath).isFile() || statSync(assetPath).size === 0) {
            issues.add(`${path.relative(PROJECT_ROOT, sourcePath)} → empty or invalid ${reference}`)
          }
        }
      }
      if (issues.size) {
        this.error(`Lumora image assets failed validation:\n${[...issues].map(issue => `- ${issue}`).join('\n')}`)
      }
    },
  }
}

function emojiAssetFilename(glyph) {
  const slug = Array.from(glyph)
    .map(character => character.codePointAt(0).toString(16).toUpperCase())
    .filter(codepoint => codepoint !== 'FE0E' && codepoint !== 'FE0F')
    .join('-')
  return `${slug}.${EMOJI_UI_SYMBOLS.has(glyph) ? 'svg' : 'png'}`
}

function listSourceEmoji(code) {
  const glyphs = new Set()
  for (const { segment } of EMOJI_SEGMENTER.segment(code)) {
    if (EMOJI_SOURCE_PATTERN.test(segment) || segment.includes('\u20e3')) glyphs.add(segment)
  }
  return [...glyphs]
}

function normalizedJsxText(value) {
  const lines = value.split(/\r\n|\n|\r/)
  let lastNonEmptyLine = lines.length - 1
  while (lastNonEmptyLine >= 0 && !lines[lastNonEmptyLine].trim()) lastNonEmptyLine -= 1

  let normalized = ''
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index]
    if (index > 0) line = line.replace(/^\s+/, '')
    if (index < lastNonEmptyLine) line = line.replace(/\s+$/, '')
    if (line) normalized += `${index > 0 ? ' ' : ''}${line}`
  }
  return normalized
}

function renderEmojiSourcePlugin() {
  return {
    name: 'lumora-emoji-image-assets',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0]
      if (!/[\\/]src[\\/].+\.jsx?$/i.test(cleanId)) return null
      if (/\.test\.jsx?$/i.test(cleanId) || /\.bak$/i.test(cleanId) || path.resolve(cleanId) === path.join(PROJECT_ROOT, 'src', 'EmojiText.jsx')) return null

      const foundEmoji = listSourceEmoji(code)
      const missingAssets = foundEmoji.filter(glyph => {
        const assetPath = path.join(PUBLIC_ROOT, 'Emojis', emojiAssetFilename(glyph))
        return !existsSync(assetPath) || statSync(assetPath).size === 0
      })
      if (missingAssets.length) {
        const missing = missingAssets.map(glyph => `${glyph} → ${emojiAssetFilename(glyph)}`).join(', ')
        throw new Error(`Lumora emoji artwork is missing from public/Emojis: ${missing}. Add each local image before using it.`)
      }

      if (!/\.jsx$/i.test(cleanId)) return null

      const ast = parse(code, { sourceType: 'module', plugins: ['jsx'] })
      const edits = []
      const isExcludedContext = tags => tags.some(tag => NON_IMAGE_TEXT_TAGS.has(tag))

      function visit(node, ancestorTags = [], parent = null) {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
          for (const child of node) visit(child, ancestorTags, parent)
          return
        }

        let tags = ancestorTags
        if (node.type === 'JSXElement') {
          const name = node.openingElement.name
          if (name.type === 'JSXIdentifier') tags = [...ancestorTags, name.name.toLowerCase()]
        }

        if (node.type === 'JSXText' && listSourceEmoji(node.value).length && !isExcludedContext(tags)) {
          const text = normalizedJsxText(node.value)
          edits.push({
            start: node.start,
            end: node.end,
            content: `{renderEmojiText(${JSON.stringify(text)})}`,
          })
        }

        const isChildExpression = node.type === 'JSXExpressionContainer' &&
          (parent?.type === 'JSXElement' || parent?.type === 'JSXFragment') &&
          node.expression.type !== 'JSXEmptyExpression' && !isExcludedContext(tags)
        if (isChildExpression) {
          edits.push({ start: node.expression.start, end: node.expression.start, content: 'renderEmojiText(' })
          edits.push({ start: node.expression.end, end: node.expression.end, content: ')' })
        }

        for (const [key, value] of Object.entries(node)) {
          if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'errors' || key === 'tokens') continue
          visit(value, tags, node)
        }
      }

      visit(ast)
      if (!edits.length) return null

      let nextCode = code
      edits.sort((left, right) => right.start - left.start || right.end - left.end)
      for (const edit of edits) {
        nextCode = `${nextCode.slice(0, edit.start)}${edit.content}${nextCode.slice(edit.end)}`
      }

      const helperPath = path.relative(path.dirname(cleanId), path.join(PROJECT_ROOT, 'src', 'EmojiText.jsx')).replace(/\\/g, '/')
      const helperImport = helperPath.startsWith('.') ? helperPath : `./${helperPath}`
      return {
        code: `import { renderEmojiText, emojiAssetUrl } from ${JSON.stringify(helperImport)};\n${nextCode}`,
        map: null,
      }
    },
  }
}

export default defineConfig({
  plugins: [{
    name: 'lumora-local-account-api',
    apply: 'serve',
    configureServer(server) {
      if (server.config.mode === "full-preview" && (process.env.LUMORA_LOCAL_FULL_PREVIEW !== "1" || process.env.VERCEL || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080")) {
        throw new Error("full-preview requires the isolated local Firebase emulators");
      }
      server.middlewares.use('/api/account', async (req,res,next) => {
        try {
          const {default: account} = await import('./api/account.js');
          await account(req,res);
        } catch (error) { next(error); }
      });
      server.middlewares.use('/api/monetization', async (req,res,next) => {
        try {
          const {default: monetization} = await import('./api/monetization.js');
          await monetization(req,res);
        } catch (error) { next(error); }
      });
    },
  }, studyGroveSourcePatches(), publicImageIntegrityPlugin(), renderEmojiSourcePlugin(), copyReleaseAssets(), react()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.lumora-local/**', '**/*-debug*.log'] },
    port: 5173,
    strictPort: true,
    https: LOCAL_HTTPS,
    proxy: {
      '/__/auth': {
        target: 'https://lumora-c8437.firebaseapp.com',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  optimizeDeps: { entries: ["index.html"] },
  build: {
    target: ["es2020", "safari15"],
    manifest: 'lumora-bundle-manifest.json',
    copyPublicDir: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name:'firebase', test:/node_modules[\/](?:@firebase|firebase)[\/]/},
            {name:'react', test:/node_modules[\/](?:react|react-dom|scheduler)[\/]/},
          ],
        },
      },
    },
  }
})

<p align="center">
  <img src="assets/logo.svg" alt="" width="96" height="96" />
</p>

<h1 align="center">Agent Lab</h1>

<p align="center">
  A pixel art laboratory that shows your <a href="https://claude.com/claude-code">Claude Code</a> agents at work, with a token board.<br />
  Claude Code ajanlarını çalışırken gösteren piksel laboratuvar ve token panosu.
</p>

<p align="center"><a href="#english">English</a> · <a href="#türkçe">Türkçe</a></p>

![Agent Lab with sample data and no background picture: characters in the lab, the token board on the right](docs/agent-lab-demo.png)

> Based on [Agents Office](https://github.com/ailtonloures/agents-office) by Ailton Loures (MIT).
> The engine, the daemon and the desktop app come from that project.

---

## English

### What it does

Agent Lab reads the records Claude Code already writes on your computer and draws them as a
laboratory:

- **Each Claude Code session is a lead** in a white lab coat, working at a bench.
- **Each subagent is a small creature.** It leaves its place, walks to a bench, works, hands over its
  result and goes back. Creatures nobody is using wait in the lab with an "Idle" tag.
- **A colored ring** shows whether a character is working, thinking, waiting for you or in error.
- **Click a character** to see its status, task, model, file, tool, duration and tokens.

### Token board

The board on the right counts the tokens in the records:

- Filters: current task, session, today, last 7 days, last 30 days, all time.
- Input, output, cache read and cache creation are kept apart.
- Comparison by agent, task and model, and a chart of the last days.
- For one character: what it used itself, what its subagents used, and both together. Every answer is
  counted once.
- An energy bar: green up to 50 % of the budget, yellow up to 80 %, red above.
- Missing data is shown as "—" and incomplete totals are marked "partial". No number is made up.

Dollar amounts are an **estimated API equivalent**, not your subscription fee. A budget only changes
colors and warnings; it never stops an agent.

| File | What it is for |
| --- | --- |
| `token-panosu/budgets.json` | Token budgets per task, session and day |
| `token-panosu/model-prices.json` | Model prices used for the estimate |
| `token-panosu/history.jsonl` | Your usage history. Created on your computer, never committed |

### Install

You need [Node.js](https://nodejs.org) 20 or newer and Claude Code.

**Windows:** double-click `lab-baslat.cmd`. The first start installs the packages and builds the
project, which takes a few minutes.

**Any system:**

```bash
corepack pnpm install --filter "agents-office..."
corepack pnpm run lab:build
corepack pnpm run lab
```

The lab opens at <http://127.0.0.1:4777>. Add `?demo` to the address to see it with sample data.
The button in the bottom left corner changes the language (Turkish, English, Portuguese, Spanish).

### Your own background

The repository has no background picture, so the lab starts with a plain dark floor. To use your own:

1. Make a PNG of exactly **1536×1024** pixels.
2. Save it as `skins/gorsel-lab/zemin.png`. Git ignores this file.
3. Furniture in another place? Change `blocked` (where nobody can walk) and `seats` (where
   characters work) in `skins/gorsel-lab/skin.json`. One tile is 32 pixels of the picture.

### Characters

`skins/gorsel-lab/actors.json` decides who is drawn with which character: `leads` are the main
sessions, `agents` matches subagent types to creatures, `fallback` is used for every other type.

The drawings are original and made by scripts. To change them you need Python with Pillow:

```bash
python tools/sprites/gen_cast.py skins/gorsel-lab/sprites
python tools/sprites/gen_creatures.py skins/gorsel-lab/sprites
```

### Privacy

- Everything stays on your computer. The server listens on `127.0.0.1` only and there is no telemetry.
- The lab only reads `~/.claude/projects`. It changes Claude Code's settings only if you install the
  optional hooks yourself.
- `history.jsonl` contains the titles of your tasks. Keep it out of anything you share.

### Development

See [DEVELOPMENT.md](DEVELOPMENT.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [DESIGN.md](DESIGN.md).
They come from the original project and still use its name, as do the package names.

### License

[MIT](LICENSE), © 2026 Ailton Loures for the original project. The logo and the default skin are
CC0 1.0. This is an independent project and is not affiliated with Anthropic.

---

## Türkçe

### Ne yapar?

Agent Lab, Claude Code'un bilgisayarına zaten yazdığı kayıtları okur ve bunları bir laboratuvar
olarak çizer:

- **Her Claude Code oturumu**, tezgâhında çalışan beyaz önlüklü bir ekip lideridir.
- **Her alt ajan küçük bir yaratıktır.** Yerinden kalkar, tezgâha yürür, çalışır, sonucunu teslim
  eder ve geri döner. Kullanılmayan yaratıklar "Boşta" etiketiyle bekler.
- **Renkli halka**, karakterin çalıştığını, düşündüğünü, seni beklediğini ya da hata aldığını gösterir.
- **Karaktere tıklayınca** durumu, görevi, modeli, dosyası, aracı, süresi ve tokenları açılır.

### Token panosu

Sağdaki pano kayıtlardaki tokenları sayar:

- Dönemler: mevcut görev, oturum, bugün, son 7 gün, son 30 gün, tümü.
- Girdi, çıktı, önbellek okuma ve önbellek yazma ayrı gösterilir.
- Ajana, göreve ve modele göre karşılaştırma ile son günlerin grafiği vardır.
- Seçilen karakter için kendi harcadığı, alt ajanlarının harcadığı ve ikisinin toplamı ayrı yazılır.
  Her yanıt bir kez sayılır.
- Enerji çubuğu bütçenin %50'sine kadar yeşil, %80'ine kadar sarı, üstünde kırmızıdır.
- Veri yoksa "—" yazar, eksik toplamlar "kısmi" olarak işaretlenir. Hiçbir rakam uydurulmaz.

Dolar tutarları **tahmini API eşdeğeridir**, abonelik ücretin değildir. Bütçe yalnızca renkleri ve
uyarıları değiştirir, hiçbir ajanı durdurmaz.

| Dosya | Ne işe yarar? |
| --- | --- |
| `token-panosu/budgets.json` | Görev, oturum ve gün başına token bütçeleri |
| `token-panosu/model-prices.json` | Tahminde kullanılan model fiyatları |
| `token-panosu/history.jsonl` | Kullanım geçmişin. Bilgisayarında oluşur, depoya girmez |

### Kurulum

[Node.js](https://nodejs.org) 20 veya üstü ve Claude Code gerekir.

**Windows:** `lab-baslat.cmd` dosyasına çift tıkla. İlk açılışta paketler kurulur ve proje derlenir,
bu birkaç dakika sürer.

**Her sistemde:**

```bash
corepack pnpm install --filter "agents-office..."
corepack pnpm run lab:build
corepack pnpm run lab
```

Laboratuvar <http://127.0.0.1:4777> adresinde açılır. Örnek veriyle görmek için adresin sonuna
`?demo` ekle. Dil, sol alt köşedeki düğmeden değişir (Türkçe, İngilizce, Portekizce, İspanyolca).

### Kendi arka planın

Depoda arka plan görseli yoktur, bu yüzden laboratuvar düz koyu bir zeminle açılır. Kendi görselin için:

1. Tam **1536×1024** piksel bir PNG hazırla.
2. `skins/gorsel-lab/zemin.png` olarak kaydet. Git bu dosyayı yok sayar.
3. Eşyalar başka yerdeyse `skins/gorsel-lab/skin.json` içindeki `blocked` (yürünemeyen yerler) ve
   `seats` (çalışma yerleri) değerlerini değiştir. Bir karo, görselde 32 pikseldir.

### Karakterler

Kimin hangi karakterle çizileceğini `skins/gorsel-lab/actors.json` belirler: `leads` ana
oturumlardır, `agents` alt ajan türlerini yaratıklarla eşler, `fallback` diğer bütün türler içindir.

Çizimler özgündür ve betiklerle üretilir. Değiştirmek için Python ve Pillow gerekir:

```bash
python tools/sprites/gen_cast.py skins/gorsel-lab/sprites
python tools/sprites/gen_creatures.py skins/gorsel-lab/sprites
```

### Gizlilik

- Her şey bilgisayarında kalır. Sunucu yalnızca `127.0.0.1` adresini dinler, telemetri yoktur.
- Laboratuvar `~/.claude/projects` klasörünü yalnızca okur. Claude Code ayarları, ancak isteğe bağlı
  hook'ları kendin kurarsan değişir.
- `history.jsonl` görev başlıklarını içerir. Paylaştığın hiçbir şeye ekleme.

### Geliştirme

[DEVELOPMENT.md](DEVELOPMENT.md), [ARCHITECTURE.md](ARCHITECTURE.md) ve [DESIGN.md](DESIGN.md)
dosyalarına bak. Bu belgeler asıl projeden gelir ve paket adları gibi onun adını kullanır.

### Lisans

[MIT](LICENSE). Asıl projenin telif hakkı © 2026 Ailton Loures'e aittir. Logo ve varsayılan görünüm
CC0 1.0 lisanslıdır. Bu bağımsız bir projedir, Anthropic ile bağlantısı yoktur.

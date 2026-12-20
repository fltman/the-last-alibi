# The Last Alibi

An original deduction game for one to six detectives in the Hotel Meridian, 1938.

![The Last Alibi · Hotel Meridian, 1938](docs/meridian.jpg)

## Build from source

Use Node.js 22.2 or newer. From the project folder run

```sh
npm ci
npm run build
npm run build:tv
npm test
```

Open the generated **The Last Alibi.html** for solo play or run `npm start` for multiplayer. The tvOS build generates the model, lighting atlas, game engine and phone assets in `tvOS/GameData`. Open the Xcode project after this step and choose your own Apple development team under Signing & Capabilities. The optional portrait studio uses a separate API key. No key is required to play.

## Apple TV med QR-kod · 2–6 spelare

Starta **The Last Alibi** på Apple TV. Spelet körs på tv:n och använder det lokala nätverket. Låt appen vara öppen under hela omgången. Använd ett betrott nätverk där enheterna når varandra. Gästnät kan blockera anslutningen.

1. Anslut telefonerna till samma nätverk som Apple TV. Tillåt åtkomst till det lokala nätverket om enheten frågar.
2. Skanna QR-koden med mobilkameran eller skriv in hela adressen under koden i webbläsaren. Välj ett unikt namn och tryck **Join game**.
3. Vänta tills alla namn syns på tv:n. Välj **Start investigation** med fjärrkontrollen eller på den första anslutna telefonen.
4. När ditt namn markeras på tv:n får du göra ett drag. Välj ett rum, en person eller **Accuse**. Sök i samma rum igen på en senare tur för att hitta nästa bevis. En romersk tvåa markerar återbesöket. Turen går vidare automatiskt efter sökningen eller förhöret. Du kan läsa klart på din telefon under nästa tur.
5. Vid förhör väljer du en av tre frågor. Alla får höra svaret och får samma ledtråd. Du kan läsa ett tidigare förhör utan att spela upp det igen. Rumsfynd och egna anteckningar är privata.
6. Öppna **Wall** för att följa de röda trådarna. Bläddra mellan ledtrådarna med pilarna, tryck på ett foto för att filtrera dem och skriv en egen anteckning i fältet under beviset. Tryck igen för att visa alla.
7. I **Casebook** visar ett ifyllt kryss vad bevisen utesluter direkt. Tryck på krysset för att se källan. Ett frågetecken markerar samband att utreda. Använd egna kryss och bockar för slutsatser.
8. En anklagelse tar hela turen. Berättaren läser upp den för alla innan resultatet visas. En felaktig anklagelse slår ut dig. Första rätta svaret vinner. Välj **Next case** för en ny omgång.

**Detektivporträtt** — Före **Join game** kan du ta en selfie eller välja en bild. Använd en tydlig bild av bara dig själv. Granska utsnittet och välj **Create noir portrait**. Först då skickas en förminskad kopia via det lokala nätverket till spelvärden och därifrån via OpenRouter till Google Gemini. Spelet sparar bara det färdiga porträttet i webbläsarens localStorage. Det visas för övriga spelare när du går med. Välj **Remove portrait** före anslutning om du vill radera det från webbläsaren. Ett sparat porträtt kan återanvändas utan bildanrop så länge du använder samma webbläsare och tv-adress. Det går alltid att spela utan porträtt.

Under framkallningen visar telefonen vilket steg som pågår och hur länge du har väntat. **Cancel** behåller din förhandsvisning så att du kan försöka igen. **Join without portrait** låter dig börja spela direkt. Har du redan ett sparat porträtt kan du använda det för att ansluta. Ett bildanrop som redan skickats kan fortfarande förbruka krediter om du avbryter.

Bildanrop kräver internet och OpenRouter-krediter. Värden tillåter två försök per biljett och tolv per bord under en timme. Mac-värden läser `OPENROUTER_API_KEY` från miljön. På en ny Apple TV kan du ange samma variabel tillfälligt i ett privat Xcode-schema vid en Debug-start. Efter **Portrait studio provisioned** används tv:ns nyckelring. Ta bort variabeln ur schemat direkt. Lägg aldrig nyckeln i GameData eller ett delat schema.

**Chanskort** — Första rundan är alltid fri. Därefter är chansen 20 procent per runda. Efter varje dragning får ni två garanterat kortfria rundor. Kortet gäller hela bordet i ett varv. De 40 korten blandas vid bordets start och återanvänds först när leken är slut, även om ni väljer **Next case**. Vissa kort styr vart ni kan gå eller vem ni kan förhöra. Andra ger privata förhandsuppgifter om möjliga fynd. Ett tips säger vad ledtråden handlar om. Det är ingen bekräftelse på skuld. Om kortet blockerar alla återstående ledtrådar får du välja fritt. Du kan alltid anklaga i början av din tur.

**Så tolkar du bevisen** — Ett villkor gäller i en riktning. Om A kräver B och du uteslutit B kan du också stryka A. Länkade uppgifter är antingen båda sanna eller båda falska. Vid en konflikt kan högst en vara sann. Alla 18 ledtrådar tillsammans ger en enda lösning.

Om en telefon tappar kontakten, öppna samma flik igen i samma webbläsare. Efter en minuts frånvaro hoppas spelaren över tills telefonen återansluts. Startar tv-appen om skapas ett nytt spel med ny QR-kod. Spel och bevis sparas i minnet. Anteckningarna lagras i mobilens webbläsare. Det senast godkända namnet fylls i automatiskt och går att ändra innan du går med. Använd samma webbläsare på samma enhet. Tv-appen använder port 4186 så att namnet kan återanvändas även efter omstart. Om tv:ns IP-adress har ändrats eller webbläsardata har rensats behöver du skriva namnet på nytt.

**Stadsfilmen** — Den ljudlösa bakgrunden ingår i tv-appen, Mac-värden och den fristående HTML-filen. Den kräver ingen nätanslutning och påverkar inte spelets ljud. Aktivera Minska rörelse på enheten före spelstart om du vill ha den stilla stadsbilden.

**Installation från Xcode** — Öppna [TheLastAlibi.xcodeproj](tvOS/TheLastAlibi.xcodeproj), välj din Apple TV som körmål och tryck ⌘R. Projektet innehåller filer för tvOS 17 och senare. Kör `npm run build:tv` när du har ändrat spelmotorn, telefonvyn, hotellet eller mediefiler. Installera om med ⌘R. Projektet kan återskapas från `tvOS/project.yml` med XcodeGen.

**Alternativ från Mac** — Dubbelklicka på **Play on TV.command** och spegla webbläsarens helskärmsvy till tv:n via AirPlay. Låt Macen och Terminal vara igång. I detta läge är Macen värd och skapar en egen QR-kod. Startprogrammet behöver Node.js.

## Play

Open **The Last Alibi.html** in a recent browser with WebGL 2. This self-contained edition includes all artwork, audio and game logic. It opens a solo case behind a sign that lists the ways to play. Choose **Multiplayer → Start pass & play** to share a device. Reloading this edition starts a fresh game. After `npm run build` the server also offers it through **Pass & play** on the start page.

Click the title or question mark for the narrated briefing. Select rooms and portraits for leads. Drag to orbit, scroll to zoom, and use the reset arrow to return to the hotel overview. Sound starts with your first interaction.

The clock advances toward midnight with each new lead. At midnight you can still review the evidence and accuse. Cross off impossible entries in the casebook. A second click marks a preferred answer, a third clears it. Search each room twice. All eighteen leads together identify one solution. You get one accusation. An incorrect one removes you from the race.

In pass and play, take one lead each turn and finish writing your private notes before closing the evidence view. Pass the device once the handoff screen appears.

## Play across devices

On the host Mac, double-click **Play Multiplayer.command**. Keep the Terminal window open. The launcher requires Node.js and opens the game in the default browser. Alternatively, run `npm ci` once if dependencies are missing, then `npm start`. The default port is 4173.

1. Choose **Multiplayer**, enter a name and choose **Host a room**.
2. Share the lobby invite link with up to five other players on the same local network. Alternatively, open the LAN address printed in Terminal on each device and enter the room code under **Multiplayer**.
3. Start once everyone has joined. Each detective gets one search, interview or accusation per turn. The next turn starts automatically. Interviews are shared. Room evidence and handwritten notes stay private.

The first correct accusation wins. Refresh the same tab within one minute to reconnect. The server holds rooms in memory until everyone leaves or the host shuts down the server. Casebook marks are private to each browser tab. Use a trusted network. No public game service is included.

## Releasing a new version

Raise the version and date in `public/version.json`, add the same version and date with a few lines at the top of `CHANGELOG.md`, then push to `main`. `npm test` checks that the two match.

On each load the start page asks GitHub once for the `public/version.json` on `main`. If that version is higher than its own, a sign shows both versions, the release notes and how to upgrade. Each browser shows it once per version. Offline, or without an answer within three seconds, the game opens as usual.

## Source and audio

Run `npm test` for case generation, networking and turn tests. Run `npm run build` after source or asset changes to recreate the portable edition. The network edition serves the files in public directly.

Both Suno arrangements of *Midnight at the Meridian* play in sequence. [Opening theme](https://suno.com/song/39d9c5cf-9b60-4811-915d-a47c31e9283c) and [lounge arrangement](https://suno.com/song/455ada4e-b403-4902-9b1b-71fe83577773). See SUNO.md for the prompt. ElevenLabs provided the briefing (Clyde), 18 interview answers (Sarah and Flint), 19 accusation fragments (Clyde), door, casebook and desk bell effects. All audio is local. No API credentials are required.

The city and cast were created with the built-in image generator. See ART.md for prompts and asset paths. The hotel, props, lighting and detective figures are rendered in Three.js.

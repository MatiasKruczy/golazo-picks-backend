// Golazo Picks backend — proxies The Odds API so the frontend never needs
// the API key exposed and never hits CORS/network issues browser-side.
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors()); // allows the frontend page to call this server from any origin

const PORT = process.env.PORT || 3000;
const ODDS_API_KEY = process.env.ODDS_API_KEY; // set this in Render's dashboard, never commit it

const LEAGUES = [
  'soccer_epl',
  'soccer_spain_la_liga',
  'soccer_italy_serie_a',
  'soccer_argentina_primera_division',
  'soccer_conmebol_copa_libertadores'
];

function confFromDiff(diff) {
  if (diff >= 2) return 'Alta';
  if (diff === 1) return 'Media';
  return 'Baja';
}

app.get('/api/live', async (req, res) => {
  if (!ODDS_API_KEY) {
    return res.status(500).json({ error: 'ODDS_API_KEY no configurada en el servidor.' });
  }
  try {
    const results = await Promise.allSettled(
      LEAGUES.map(league =>
        fetch(`https://api.the-odds-api.com/v4/sports/${league}/scores/?apiKey=${ODDS_API_KEY}&daysFrom=1`)
          .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      )
    );

    let liveGames = [];
    results.forEach(r => {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        liveGames = liveGames.concat(r.value.filter(g => !g.completed && Array.isArray(g.scores) && g.scores.length));
      }
    });

    const matches = liveGames.map((g, i) => {
      const homeScore = Number(g.scores.find(s => s.name === g.home_team)?.score ?? 0);
      const awayScore = Number(g.scores.find(s => s.name === g.away_team)?.score ?? 0);
      const diff = Math.abs(homeScore - awayScore);
      const leader = homeScore === awayScore ? null : (homeScore > awayScore ? g.home_team : g.away_team);
      return {
        id: 'live' + i,
        liga: g.sport_title,
        home: g.home_team,
        away: g.away_team,
        homeScore,
        awayScore,
        confianza: confFromDiff(diff),
        pick: leader ? `${leader} gana` : 'Empate se sostiene',
        razon: 'Marcador en vivo obtenido de The Odds API.'
      };
    });

    res.json({ matches, updatedAt: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
});

app.get('/', (req, res) => res.send('Golazo Picks backend OK. Usa /api/live'));

app.listen(PORT, () => console.log(`Servidor escuchando en puerto ${PORT}`));

// A short, playable guide. Detailed rules are folded under the relevant
// topic, so a first game never requires reading the entire manual.
export function guide({ math, s, page, btn, icon }) {
  const more = (question, answer) => `<details><summary>${question}</summary>${answer}</details>`;
  const topics = [
    [
      'start',
      'Compass',
      'First game',
      'Race to 25 countries',
      `
      <p>Eight rivals are building empires too. Be the first to hold <strong>25 countries</strong>. Keep playing to unite the world!</p>
      <ol>
        <li>Choose your home and press <strong>Lead</strong>. Mexico has several neighbors and is a good place to start.</li>
        <li>Pick a neighbor. Try Guatemala from Mexico. Choose <strong>Plan attack</strong> and check the trip.</li>
        <li>Choose <strong>Suggest team</strong> for help. Check the price and arrival day. Send your order to start the clock.</li>
      </ol>
      <p>Watch for the flag! Your troops claim the country on arrival if they win. Your home is safe from rivals, but unhappy citizens can rebel.</p>
      ${more('How do I pause or change speed?', `<p>Press <strong>Space</strong> to pause or play. Use <strong>1</strong>, <strong>2</strong> or <strong>4</strong> to set the speed. Inspecting a menu pauses the campaign. Starting a project, training, sending an order or changing an agreement or policy starts time again.</p>`)}
      ${more('Can I change how tough the rivals are?', `<p>Use <strong>Settings</strong> or <strong>Standings → Campaign difficulty</strong>. On Normal, rivals check for new troops every 6 days, even when they stop expanding. Hard and Expert give them more troops and shorter waits. Changes affect future turns.</p>`)}
    `,
      s ? ['goals', 'Choose a goal'] : ['drill', 'Try a battle'],
    ],
    [
      'map',
      'Map',
      'Explore',
      'Find your way',
      `
      <p><strong>Slide two fingers</strong> to move the map. <strong>Pinch</strong> to zoom, or hold Option and scroll. For a different view, Shift-drag to turn or tilt. In Safari, twist two fingers to turn. For a wheel mouse, choose <strong>Settings → Controls → Mouse</strong>.</p>
      <p>Type <strong>/</strong> and search for any country, region or city. Use <strong>G</strong> to spin the globe and <strong>E</strong> to see your empire. You can also drag in the little overview map.</p>
      ${more(
        'What do the map buttons do?',
        `<p><strong>Political</strong> shows who owns each country. Zoom out to see the names of growing empires. When the overview is visible, use its name button to switch to countries. <strong>Terrain</strong> shows mountains and deserts. <strong>Regions</strong> shows local boundaries. <strong>B</strong> turns Borders only on or off.</p>
        <p>Use <strong>Buildings</strong> to find projects. Tap a gray + to open a building plan. Choose Airport to find airports. Tap one to visit it in the capital. Custom countries show buildings on the world map only.</p>`,
      )}
      ${more('How do I visit a city?', `<p>Choose France and <strong>Explore</strong> to see the Eiffel Tower in Paris. Every original capital has a street map. Search for streets or use the stops at the bottom. Use <strong>Projects</strong> in one of your capitals to build. Try searching for <strong>Knoxville</strong> to see the Sunsphere or Neyland Stadium.</p>`)}
      ${more('Can I draw a country?', `<p>Press <strong>C</strong> or pick <strong>Edit → Create a country</strong>. Choose regions, draw a shape or add a territory. In Draw, tap three or more corners, then drag the dots to change the shape. Name the country and capital. Click the flag to cycle designs.</p><p>Choose <strong>Add to map → Play this map</strong>. Start fresh to lead your creation, or continue a copy if it fits your campaign. Click a name under Map changes to edit it. <strong>My maps</strong> opens your other saves.</p><p>To give land to a neighbor, choose <strong>Move a border</strong>, pick two countries, then select regions or draw an outline.</p>`)}
    `,
      ['settings', 'Map settings'],
    ],
    [
      'build',
      'Hammer',
      'Build & train',
      'Grow your cities',
      `
      <p>Choose a country you own and click <strong>Build</strong>. Choose a project to see its cost and what it unlocks. The gold button spends points and local materials. You can build several things at once.</p>
      <p>Switch to <strong>Train</strong>. Mix types with <strong>+</strong>, <strong>+5</strong> or type a number. <strong>Max</strong> spends the remaining budget on one type. Use <strong>Assign to</strong> for a new or existing group. Check the total before you confirm. One order can train up to 500.</p>
      ${more('Where do I get tanks, jets and ships?', `<p>Train infantry anywhere you own. Build an <strong>industrial district</strong> for tanks, an <strong>airport</strong> for jets or a <strong>harbor</strong> for ships. A harbor needs a coast and opens sea routes. Conquered countries keep their facilities. Railways speed travel.</p>`)}
      ${more('Will this get me there sooner?', `<p>Choose a railway, airport or harbor. When a trip would change, click <strong>Compare routes</strong>. Check how long it takes to build and whether you can still get there in time.</p>`)}
      ${more('Can I ride a train?', `<p>Reach 5 countries and open <strong>Goals → Great Projects</strong>. Choose Atlas Express. Finish 3 railways in a row on land. Come back to take a ride and earn 1 more influence each day. Or finish 2 universities for a star observatory and 2 extra points every day. You can earn both!</p>`)}
      ${more('Why can’t I build here?', `<p>Each building uses one of 2–6 slots. Each country holds 60–100 materials and normally recovers 5 per game day. Select a project under construction to see the time left or cancel it for a refund up to the local limit. You can train with no free slots.</p>`)}
      ${more('How do I earn more?', `<p>Complete <strong>Goals</strong> for automatic rewards. You normally earn 1 development point per country each day and 2 extra for each city expansion. A university pays points daily and when you expand.</p><p>Influence pays for new territory. Industry helps you build faster and earn influence. Every five countries add one more influence per day. A free group arrives at home at 5, 10, 20 and every ten countries after that.</p>`)}
    `,
      s && ['facilities:' + s.home, 'Build at home'],
    ],
    [
      'orders',
      'Route',
      'Send troops',
      'Choose a team',
      `
      <p>Press <strong>T</strong> for Troops. Choose <strong>Attack</strong> or <strong>Defend</strong>, or search by country or capital. <strong>Urgent</strong> shows countries in trouble. The arrows beside the flag let you compare trips. Choose <strong>From</strong> to send from a single country or your whole empire.</p>
      <p>Use <strong>50%</strong> to send half the available units. Adjust the slider or the four type totals. <strong>Keep guards in place</strong> protects assigned groups, challenged countries and the last guard on exposed borders. Pick units individually to override it.</p>
      <p>Choose <strong>Defend</strong> to travel to your own country for free. <strong>Attack</strong> sends troops to a neighbor by land or sea. On the map, point to a highlighted country for the cost and arrival day. Click to check your route before sending.</p>
      ${more('What if I change the destination?', `<p>The map only counts units that can reach the new destination. The percentage sticks to your original pool. On the map, press <strong>A</strong> to include all ready troops, even guards. Shift-click to add or remove a unit. Escape cancels your selection.</p>`)}
      ${more('How do I reuse the same team?', `<p>Choose <strong>Pick units</strong> for individual choices. Choose your team, then <strong>Save group</strong>. Use a saved name to recall the ready members. Use + and − to combine groups. A white notch identifies your units. Tap a flag with a number to manage that stack.</p>`)}
    `,
      s && ['units', 'Choose troops'],
    ],
    [
      'defense',
      'ShieldCheck',
      'Defend',
      'Protect the border',
      `
      <p>A challenge pauses play. Send a guard before the deadline or make peace. Press <strong>D</strong> to review your borders. The defense map shows challenges in red, gaps in orange, guards in green and incoming help in blue.</p>
      <p>Check <strong>Cover borders</strong>. Send spare groups to several gaps for free. The plan leaves the last guard at each exposed border. You can train locally too.</p>
      ${more('Can troops follow a moving border?', `<p>Open Troops, select units and choose <strong>Guard borders</strong> or press <strong>Guard</strong> by a saved group. Cover all borders, stay near a country or face a rival. Review the routes and start guard duty.</p><p>Every day the guards check for open borders. They move through friendly territory for free and never start attacks. A trip interrupts duty until they arrive. Use <strong>D → Standing orders</strong> to change an assignment. Troops already traveling finish their trip.</p>`)}
      ${more('How many challenges can I get?', `<p>A challenge lasts ten days. You can face two at once from 10 countries and three from 25. Open News to review them. An alert after a loss can help you choose replacements. You decide what to buy.</p>`)}
    `,
      s && ['command', 'Review borders'],
    ],
    [
      'battle',
      'Swords',
      'Battles',
      'See what happened',
      `
      <p>Watch the teams meet when they arrive. Independent countries without defenders get a flag ceremony. <strong>News</strong> keeps your last 12 battle and arrival replays.</p>
      <p>Switch <strong>Camera</strong>, try <strong>½ speed</strong>, or drag the time bar. Choose <strong>Photo</strong> to freeze the scene, drag to turn and pinch to zoom. Save a picture without the buttons. The figures represent the teams. The totals show all groups. Replay controls cannot change a result.</p>
      ${more('How do I skip scenes or practice?', `<p>Use Continue to go back immediately. In <strong>Settings → Show scenes</strong>, choose Battles only or Replays only. With Animation off, use Play to start a replay. Practice battles are free, with no losses or rewards.</p>`)}
      ${more('Can I see my whole campaign again?', `<p>Open <strong>News → Time-lapse</strong>. Press Play to see how the borders changed. Drag the slider and choose <strong>Save map</strong> to keep a picture. Your real troops stay right where they are.</p>`)}
      ${more('What do the loss ranges mean?', `<p>0–2 means that team could lose zero, one or two groups. Only the groups in a fight are at risk. The forecast changes if reinforcements arrive. Your last group survives battles but can join a rebellion.</p><p>When defenders have more than twice your strength you can be turned back. A failed order costs influence. Both sides can lose groups. Try the suggested team and watch how a matching group changes the forecast.</p>`)}
      ${more('What if I need more influence?', `<p>A matching group on the trip saves four influence, up to the rival’s strength. To wait for more, choose <strong>Review on map</strong> and <strong>Run until ready</strong>. The clock pauses when you can afford the order.</p>`)}
    `,
      s ? ['news', 'Replays & practice'] : ['drill', 'Try a battle'],
    ],
    [
      'peace',
      'Handshake',
      'Agreements',
      'Find a partner',
      `
      <p>Choose another country, then <strong>Pact</strong>. A deal applies to all the countries in the same rival empire. <strong>Trade</strong> earns points. <strong>Non-aggression</strong> and <strong>Alliance</strong> also prevent challenges.</p>
      <p>Each deal blocks attacks against the partner. Choose <strong>Review agreement</strong> to see what will happen before ending it.</p>
      ${more('What does a policy do?', `<p><strong>Growth</strong> helps you expand. <strong>Industry</strong> speeds up building. <strong>Diplomacy</strong> rewards agreements. After a change, wait ten days before changing again.</p>`)}
      ${more('Can a country join for free?', `<p>Hold all its neighbors, including those across sea links. At least one must share a land border. This cuts the price in half after match bonuses, rounded up.</p><p>Once you hold three countries, an unguarded neighbor can join after ten full days surrounded. An agreement, an attack underway or a gap stops the count. A rival home never joins this way. Check <strong>Defense → Surrounded</strong>.</p>`)}
      ${more('What happens if I capture a rival home?', `<p>If the rival still holds its founding country and you take it, its other countries join too. Other troops heading there continue for free. Unneeded influence returns up to your storage limit.</p>`)}
    `,
      s && ['partners', 'Find a partner'],
    ],
    [
      'sky',
      'Wind',
      'Skyship',
      'Fly the Aurora',
      `
      <p>Press <strong>F</strong> or choose <strong>Skyship</strong>. Send a delivery to a country you own. One trip costs one fuel. You earn one fuel every 12 game days when there’s room.</p>
      <ul><li><strong>Festival</strong> cheers up the country and can end a rebellion.</li>
        <li><strong>Builders</strong> bring materials and shorten projects. A project always needs its final day.</li>
        <li><strong>Airlift</strong> moves spare infantry straight from another country. It leaves the guards behind.</li></ul>
      <p>Try a new destination to stamp your <strong>Passport</strong>. Earn upgrades at 3, 6, 10, 15 and 25 different countries.</p>
      ${math ? more('Can I earn more fuel?', `<p>Choose <strong>Sky Mail</strong> for a three-stop delivery. Pick Scout, Pilot or Ace. Solve a puzzle at each capital and earn one fuel if there’s room. Hints and retries are free. This trip does not change your Academy record.</p>`) : ''}
    `,
      s && ['skyship', 'Open the hangar'],
    ],
    [
      'people',
      'Users',
      'Citizens',
      'Keep people happy',
      `
      <p>Press <strong>H</strong> to check happiness. Peaceful countries keep their happiness forever. A battle at home costs 6–10 happiness in that country. Venues soften the loss. A Mega Amusement Park blocks it.</p>
      <p>Below 50%, people recover for free every 10–14 days. Below 40%, production falls by half. Get back to 40% within three checks or a rebellion starts. <strong>Help all</strong> restores countries in unrest to 50% for 5 points each, most urgent first.</p>
      ${more('Which festival should I try?', `<p>Festivals are optional. At 80%, a <strong>Golden Age</strong> boosts production and training by 25%. Play higher or lower with the governor for +20 happiness. Lose or leave and you spend 5 points. A <strong>Local Fair</strong> unlocks Supply Drop Match-3 for up to +30.</p><p>A <strong>Grand Stadium</strong> unlocks Royal Pachinko. Try eight different boards or choose one before your first shot. Hit all ten stars for +50 and a crown. Hold an entire region or continent to host a festival for everyone there.</p>`)}
      ${more('How do I stop a rebellion?', `<p>Play a festival to reach 40% peacefully. Troops who switched sides won’t return. Or choose <strong>Send troops to reconquer</strong>. Send at least as many troops as there are rebels. You can also train loyal troops there and choose <strong>Reconquer</strong>. Victory restores 50% happiness.</p>`)}
      ${more('What comes after uniting the world?', `<p>Keep every country at 40% or higher for 36 game days to earn the Happy world medal. Then beat your best streak!</p>`)}
    `,
      s && ['citizens', 'Meet your citizens'],
    ],
    math && [
      'math',
      'GraduationCap',
      'Math',
      'Earn more play time',
      `
      <p>The timer counts real playing time. Speed only changes game days. Pausing, planning and practicing stop the countdown. Festival games count, but you can finish the current round.</p>
      <p>At zero the game pauses. Solve the problem or set to earn more time. Hints and retries are welcome. Use <strong>Unlock time</strong> to come back after a rest.</p>
      ${more('How do I practice?', `<p>Open <strong>Practice</strong> for ten mixed problems. Choose Answer only or Show every step. In whole-number multiplication, enter each small result such as 45 for 5 × 9. The game handles carries and guides you through the column sums. You can change the goal, topic or difficulty and resume later.</p>`)}
      ${more('How do I level up?', `<p>Math breaks rotate topics. Two independent solutions in one skill raise its difficulty. Three independent Core or Challenge solutions earn mastery. Check <strong>Academy</strong> for your progress or play Sky Mail for bonus fuel.</p>`)}
    `,
      ['practice', 'Try practice'],
    ],
  ].filter(Boolean);
  const [key, glyph, , heading, body, action] = topics.find((t) => t[0] === page) || topics[0];
  const route = topics
    .map(([id, k, title]) => btn('guide:' + id, icon(k) + title, id === key ? 'current-topic' : ''))
    .join('');
  return `<section class="desk guidebook">
    <nav aria-label="How to play">${route}</nav>
    <div class="guide-page"><div class="guide-title"><h3>${icon(glyph)}${heading}</h3>
     ${action ? btn(action[0], action[1] + icon('ArrowRight'), 'secondary') : ''}</div>
     <article tabindex="0">${body}</article></div>
  </section>`;
}

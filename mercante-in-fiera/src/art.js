// The fair's printing plates. Each illustration is drawn in the same 100-unit square.
// A face is shared by the two packs; the backs use independent printing blocks.
const ink = '#342a24'
const paper = '#fff1cb'
const red = '#b74232'
const teal = '#27716a'
const gold = '#e5ad4a'
const blue = '#476982'
const rose = '#da866a'
const dark = '#344747'
const hatch = 'url(#hatch)'
const path = (d, fill = 'none') => '<path d="' + d + '" fill="' + fill + '"/>'
const circle = (cx, cy, r, fill = paper) => '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '"/>'
const oval = (cx, cy, rx, ry, fill) => '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"/>'
const group = (transform, parts) => '<g transform="' + transform + '">' + parts + '</g>'
const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('')
const ray = (count, draw, x, y) => repeat(count, i => group('rotate(' + i * 360 / count + ' ' + x + ' ' + y + ')', draw))
const star = (x, y, size, fill = gold) => group('translate(' + x + ' ' + y + ') scale(' + size + ')', path('M0 -7L2 -2 7 0 2 2 0 7 -2 2 -7 0 -2 -2Z', fill))
const wheel = (x, y, radius) => circle(x,y,radius,dark) + circle(x,y,radius*.65,paper) + circle(x,y,radius*.23,gold)

const plates = [
  ['La giostra a nastri',
    path('M48 22V5L69 9 50 16',red)+path('M10 44Q37 34 49 18Q63 34 90 44L85 52H15Z',gold)+path('M11 44L29 45 49 19 39 45H58L49 19 71 45H90',red)+path('M15 46H85V52Q80 60 74 52Q68 60 61 52Q55 60 49 52Q43 60 37 52Q31 60 25 52Q20 60 15 52Z',teal)+path('M23 56V78M49 55V85M76 56V77')+path('M13 85Q50 77 87 85L82 91H18Z',red)+repeat(2,i=>group('translate('+i*43+' 0)',path('M14 71L19 67 22 68 26 61 31 63 29 69 26 71 26 78 23 78 21 73 18 76 14 76Z',paper)))],
  ['Il drago di carta',
    path('M22 44Q7 49 13 67T28 84Q48 92 44 77Q40 70 35 75')+path('M17 49L9 43 12 54 7 58 16 61M21 81L15 86 23 88 27 93 29 86',red)+path('M21 44L42 15 79 25 91 41 74 40 85 51 71 57 84 65 54 69Z',teal)+path('M21 44L42 15 45 34 79 25 55 46 84 65 54 69Z',gold)+path('M21 44L55 46 54 69M55 46L42 15M64 32L70 30')+circle(69,35,2,ink)+path('M76 52L91 56 94 52M65 61L78 74 87 73',red)],
  ['La volpe tamburina',
    path('M56 77Q85 81 88 52Q99 82 73 89Q60 92 52 86Z',red)+path('M88 52Q96 63 91 73L84 71Z',paper)+path('M30 88L37 60 43 51 58 50 65 64 59 87Z',teal)+path('M33 45L21 23 41 30Q46 25 55 27L69 16 66 40 73 44 50 60 24 47Z',red)+path('M24 41L45 47 50 56 54 46 69 39 72 44 50 60 24 47Z',paper)+path('M27 29L34 34M61 27L63 24M34 39L39 40M56 37L61 35')+circle(49,50,2,ink)+path('M16 57L39 70M64 54L50 71')+oval(41,76,22,6,gold)+path('M19 76V85Q39 95 63 85V76Q40 85 19 76Z',red)+path('M20 78L27 87 31 80 38 89 44 81 50 88 56 79 61 84')],
  ['La mongolfiera',
    path('M38 66L44 83M62 65L56 83M48 66L48 83')+path('M38 65Q9 42 21 22Q29 7 50 7Q76 7 81 29Q87 44 62 65L58 70H42Z',red)+path('M43 69Q18 31 40 9Q29 35 47 69M53 69Q72 31 55 8Q79 28 59 67Z',gold)+path('M49 8Q33 34 49 68Q60 37 49 8Z',paper)+path('M18 31Q51 52 82 30M19 39Q50 60 82 38')+path('M39 82H60L57 94H43Z',teal)+path('M42 86H58M44 89H57')],
  ['La luna in barca',
    path('M22 66Q8 49 20 31Q27 21 37 20Q23 50 53 53Q41 71 22 66Z',gold)+path('M24 37Q27 36 29 38M28 46L32 46M30 50Q34 52 37 49')+path('M56 69V20L77 52H57Z',paper)+path('M58 25L67 51H72Z',red)+path('M54 19V10L69 14 56 18',red)+path('M10 62Q50 83 92 58Q80 86 46 87Q18 85 10 62Z',teal)+path('M16 69Q49 87 85 68M24 86Q35 91 46 89M48 92Q64 94 78 87')+star(77,20,.75)+star(43,34,.5)],
  ['La mela laccata',
    path('M48 39L60 6 65 8 52 41Z',gold)+path('M52 34Q59 19 77 22Q71 36 52 34Z',teal)+path('M48 36Q16 20 16 55Q17 74 34 88Q41 94 49 88Q59 96 67 87Q85 69 83 51Q81 27 56 34Z',red)+path('M18 48Q26 38 30 48Q30 64 36 56Q38 44 45 56Q48 66 53 53Q56 42 61 53Q67 65 72 49Q77 44 83 51')+path('M26 50Q24 62 30 69M28 72L32 77',paper)+path('M64 81L72 72M61 84L70 75M59 85L65 79')],
  ['La lanterna dei grilli',
    path('M33 31Q30 5 49 5Q67 5 66 30M38 25Q36 11 49 11Q60 12 61 25')+path('M19 35L32 25H66L82 35 73 41H26Z',teal)+path('M26 41H73L68 76 58 85H40L31 76Z',gold)+path('M31 40L42 44 44 77 33 73Z',paper)+path('M42 44H60L59 75 44 77Z',gold)+path('M61 44L70 40 65 73 59 75Z',hatch)+path('M34 77Q48 83 66 76L69 86Q50 93 30 86Z',teal)+path('M41 65L53 61 58 62 60 58M49 62L42 54 38 66M48 66L54 69 59 68M59 61L64 57')+circle(57,61,2,ink)],
  ['Il cavallo di latta',
    path('M13 80Q49 100 87 75Q78 96 48 96Q24 96 13 80Z',red)+path('M28 63L26 80 33 83 42 64M57 63L69 80 75 78 68 58',gold)+path('M25 47Q18 39 12 45Q6 48 7 68Q11 55 17 58Q19 66 26 63Z',dark)+path('M21 52Q26 39 47 43L59 40 61 25 69 15 72 23 78 13 78 29 87 40 83 47 73 45Q66 53 69 60Q57 72 33 66Q20 67 21 52Z',paper)+path('M56 40L57 24 68 17 61 28 65 27 60 34 64 34 59 43Z',red)+path('M32 44H51L47 56H37Z',teal)+circle(76,33,1.8,ink)+path('M69 30L80 43 84 42M26 53Q29 48 32 49')+circle(35,62,2,gold)],
  ['La ruota delle stelle',
    circle(49,40,28,'none')+circle(49,40,23,'none')+ray(8,path('M49 40V12'),49,40)+path('M48 40L29 88H36L50 55 64 88H71L52 40Z',red)+ray(8,circle(49,12,2,gold),49,40)+repeat(8,i=>{const angle=i*Math.PI/4;const x=49+28*Math.sin(angle),y=40-28*Math.cos(angle);return group('translate('+x+' '+y+')',path('M-6 2L-4 9H4L6 2Z',i%2?teal:gold))})+star(49,40,1.4)+path('M21 91H77',dark)],
  ['La balena volante',
    path('M23 59Q20 45 8 42Q17 40 25 47Q27 39 34 36Q34 46 30 52Q45 61 52 51Q69 33 85 48Q96 63 78 73Q51 88 23 59Z',blue)+path('M32 62Q45 74 62 69Q74 73 87 62Q81 81 60 78Q41 80 32 62Z',paper)+path('M45 61Q47 75 56 77L60 68',teal)+circle(77,54,2.4,ink)+path('M74 63Q81 64 86 60M59 42Q54 30 46 28M61 41Q61 24 54 20M63 40Q67 27 76 26')+star(54,16,.55)+circle(44,25,2.5,gold)+path('M23 53L8 60 13 64M26 57L13 69 17 72',red)],
  ['Il pifferaio a righe',
    path('M39 62L29 90 40 90 50 71 56 92 66 91 61 62Z',gold)+path('M29 88L18 92 19 95H40V89M57 89L56 95H77Q75 91 65 88',dark)+path('M38 40Q47 39 55 42L64 68Q49 75 28 64Z',teal)+path('M35 48L56 54M33 53L59 60M32 58L60 66',paper)+path('M39 24Q39 16 54 17L58 29 65 32 58 34Q56 43 47 42L40 36Z',rose)+path('M27 27L39 18 42 6 55 14 60 17 64 19Z',red)+path('M54 32L86 41 85 45 53 35Z',gold)+path('M37 45Q28 46 31 54Q36 61 57 42L55 38 38 49M53 45Q55 56 65 47L72 42 69 38 62 43',rose)+circle(54,27,1.3,ink)],
  ['La scarpa a molla',
    path('M28 66Q79 67 72 72Q68 77 30 75Q20 78 28 80Q36 84 68 80Q81 80 73 85Q64 89 30 86Q23 88 30 90Q48 95 69 90')+path('M20 32L40 22 49 37 53 51Q65 54 75 43Q84 36 90 47Q99 65 72 68L23 66Q16 62 16 55Z',red)+path('M18 57Q41 66 70 62Q85 61 92 52L91 61Q80 73 20 65Z',gold)+path('M20 32L38 19 43 27 23 39Z',teal)+path('M32 38L42 33M35 42L45 37M38 46L48 42M43 49L51 46')+path('M70 53Q77 48 81 49M25 47L24 53')+star(73,24,.75)],
  ['Il mulino a spilli',
    path('M46 49L53 49 59 90 52 93Z',gold)+ray(4,path('M48 44L21 16 49 21 55 41Z',teal)+path('M48 44L21 16 36 43Z',paper),49,44)+ray(4,path('M37 22L48 28M40 26L49 31'),49,44)+circle(49,44,6,red)+circle(49,44,2,gold)+path('M52 72L55 81M53 78L55 84')+star(77,69,.55)],
  ['La maschera alata',
    path('M63 61L72 58 87 90 83 92Z',gold)+path('M47 42Q28 26 9 23L18 39 9 36 23 51 14 50Q26 67 42 65L50 74 59 65Q77 68 89 48L79 50 93 34 83 39 91 21Q69 28 53 42Z',teal)+path('M11 25Q30 34 42 48M17 39L37 51M19 51L32 57M89 23L57 47M85 37L67 49M83 51L72 56')+path('M20 47Q34 32 49 47Q65 32 81 46Q75 65 58 61L50 73 43 61Q28 65 20 47Z',red)+path('M26 48Q36 42 43 51Q35 59 26 48ZM57 51Q66 41 75 47Q69 56 57 51Z',paper)+star(49,52,.65)],
  ['Il cane a sonagli',
    path('M26 48Q16 43 14 29Q3 45 19 55',dark)+path('M21 48Q31 42 46 47Q61 48 65 32Q65 21 73 20L83 30 94 33 90 42 80 43 74 62 65 66 63 84 55 85 56 67 38 64 29 83 19 82 25 61Q19 58 21 48Z',gold)+path('M69 21Q61 21 59 32Q58 48 63 50Q73 48 75 27Z',dark)+path('M64 46L81 48 78 53 63 51Z',red)+circle(72,57,4,gold)+path('M69 58H74')+circle(81,31,1.8,ink)+path('M87 33L94 33 91 38Z',ink)+path('M27 49Q32 47 37 49L34 56 28 56ZM39 51Q44 48 49 52L47 56 43 57Z',rose)+path('M19 82L16 86H29L30 82M55 84L53 88H64L63 84',teal)],
  ['Il teatrino rosso',
    path('M15 27L49 10 86 27V88H15Z',teal)+path('M19 31H82V77H19Z',dark)+path('M18 31H48Q42 48 29 53L37 76H19ZM82 31H53Q58 46 73 53L65 76H82Z',red)+path('M21 37L28 50 32 38M77 37L72 50 68 38M20 69L27 57M78 70L74 57')+path('M17 29H84V36Q79 42 72 36Q65 42 56 36Q48 43 40 36Q30 43 24 36Q20 41 17 36Z',gold)+star(50,22,.80)+path('M12 78H88V87H12Z',gold)+path('M13 87H87V92H13Z',red)+path('M41 76L44 65 50 60 56 63 62 74Z',paper)+circle(50,57,4,rose)+path('M44 56L50 47 56 55Z',gold)+path('M43 67L36 62M57 67L65 60',paper)],
  ['La coppa del mago',
    path('M19 38Q48 48 79 38Q77 57 56 66V79L70 85V90H28V85L43 79V66Q23 60 19 38Z',gold)+path('M21 43Q9 38 10 48Q11 57 30 58M78 43Q91 37 90 48Q88 58 70 59')+oval(49,38,30,7,red)+path('M25 46Q38 56 42 59M28 52L38 59M50 68V79M33 84Q49 88 65 84')+path('M39 32Q30 24 36 17M53 30Q64 22 54 17')+star(48,17,.95)+star(67,23,.55)+circle(37,13,1.8,teal)],
  ['Il gallo segnavento',
    path('M48 58H53V91H48Z',teal)+path('M11 71H80L77 66 92 73 78 80 80 75H13L8 80 10 73 7 66Z',gold)+path('M36 48Q12 51 9 31Q13 37 23 35Q13 27 14 14Q23 26 31 28Q29 19 34 17Q35 28 43 34Q55 36 58 25Q61 19 67 23Q77 23 75 36L83 38 74 40Q71 56 55 60Q40 64 30 53Z',red)+path('M58 25L58 17 64 20 67 12 70 20 76 18 74 27Z',red)+path('M35 43Q48 41 57 38Q55 53 42 54Z',teal)+path('M44 45L53 42M44 49L51 45M41 58L38 66 45 66M54 59V65L60 66')+circle(68,31,1.6,ink)],
  ['Il cono di castagne',
    path('M17 40L80 34 55 93Z',paper)+path('M17 40L58 52 55 93Z',red)+path('M58 52L80 34 70 57 58 70Z',gold)+path('M24 49L52 76M27 55L50 78M31 62L48 80M62 64L69 56')+path('M20 38Q16 24 27 22L31 16 34 23Q44 30 40 39Z',dark)+path('M38 35Q37 17 51 15L56 10 56 17Q67 27 59 36Z',red)+path('M53 38Q55 23 70 22L75 18 75 24Q83 29 78 35Z',dark)+path('M29 43Q26 29 39 27L43 23 45 29Q56 37 52 47Z',gold)+path('M45 47Q43 33 57 32L61 28 62 33Q70 36 68 41L58 50Z',rose)+path('M25 26L29 24M45 20L51 18M56 36L60 34',paper)],
  ['Il razzo di stoffa',
    group('rotate(27 49 49)',path('M40 61L34 74 40 73 36 90 46 81 50 94 54 80 64 87 59 69Z',gold)+path('M39 47Q25 51 24 72L39 62M60 46Q77 53 76 72L61 62',teal)+path('M38 62Q32 33 49 8Q69 32 62 62Z',paper)+path('M38 35Q40 20 49 8Q58 20 61 30Z',red)+circle(50,45,7,blue)+circle(49,44,3,paper)+path('M39 60H62V67H39Z',red)+path('M45 74L44 81M52 70V79'))+star(18,30,.65)+star(78,61,.65)],
  ['La chiave del banco',
    group('rotate(38 48 52)',path('M44 40H54V65H69V74H62V79H55V90H44Z',gold)+path('M48 53V84M56 69H63')+path('M49 10Q58 8 61 19Q74 19 73 30Q71 39 61 38Q57 48 49 45Q39 47 36 38Q25 39 24 30Q22 20 35 19Q38 9 49 10Z',gold)+path('M49 17Q55 27 62 28Q54 31 49 39Q44 32 36 28Q44 24 49 17Z',teal)+circle(49,28,2,paper))+star(17,35,.6)+star(77,61,.65)],
  ['L’anatra a rotelle',
    path('M17 76L7 80 4 77M23 77H78',red)+wheel(30,81,8)+wheel(66,81,8)+path('M15 45Q24 51 35 47Q47 42 57 49Q57 42 52 35Q45 21 55 15Q69 6 77 19Q79 23 77 28L91 31 78 36Q72 44 78 54Q84 73 65 76Q45 80 27 72Q13 63 15 45Z',gold)+path('M77 27L92 29 89 34 76 35Z',red)+circle(69,23,2,ink)+path('M24 52Q40 61 60 51Q56 74 34 65Z',teal)+path('M33 59L48 60M37 63L49 62')+path('M52 39Q59 43 70 40L74 44Q63 49 56 46Z',red)],
  ['L’organetto blu',
    path('M15 38L25 31 38 32V73L27 80 15 76Z',blue)+path('M58 31L71 25 84 30V72L73 77 58 73Z',teal)+path('M38 35L58 29V73L38 71Z',rose)+repeat(4,i=>path('M'+(38+i*5)+' 35l2 -3v38l-2 2Z',i%2?gold:red))+path('M18 42L26 39V71L18 73Z',paper)+repeat(7,i=>path('M18 '+(45+i*4)+'l8 -2'))+path('M72 38V67M76 37V65')+repeat(5,i=>circle(65,40+i*6,1.3,gold))+path('M20 33Q17 16 32 17Q40 17 42 29M66 26Q71 13 78 20')+path('M85 42L92 38V29')+circle(92,27,3,gold)+path('M22 83Q47 98 72 80')+path('M24 80Q49 93 69 77')],
  ['La bilancia dei dolci',
    path('M48 20H53V78L65 86H36L48 78Z',teal)+path('M15 32L82 21 83 25 16 36Z',gold)+circle(50,27,5,red)+path('M18 34L7 62H32L18 34ZM80 25L67 52H93L80 25Z')+path('M6 62H33Q29 77 18 76Q9 74 6 62Z',red)+path('M66 52H94Q90 66 81 66Q70 64 66 52Z',red)+circle(76,48,4,gold)+circle(83,48,4,rose)+circle(80,43,4,paper)+path('M28 87H72L77 92H23Z',gold)+star(50,14,.7)],
  ['Il cilindro abitato',
    path('M40 43Q25 17 31 9Q39 2 47 36Q48 12 57 10Q65 11 55 43Z',paper)+path('M35 14L43 34M56 16L51 34',rose)+oval(47,44,12,10,paper)+circle(43,41,1.5,ink)+circle(52,41,1.5,ink)+path('M45 45L49 45 47 48Z',rose)+path('M14 48Q40 43 85 43L68 58 72 84Q48 93 27 83L31 57Z',dark)+oval(49,48,37,8,teal)+path('M33 45Q47 39 61 44L63 50Q47 54 32 50Z',paper)+path('M27 72Q49 79 70 71L71 80Q52 88 27 80Z',red)+path('M35 59V69M39 59V70',paper)+star(79,24,.75)],
  ['La trottola reale',
    group('rotate(-16 50 50)',path('M46 27L46 15 54 14 55 28Z',gold)+oval(50,14,9,4,teal)+path('M18 42Q22 29 45 25Q65 23 81 39Q87 44 79 51L53 79H47L20 53Q13 48 18 42Z',red)+path('M18 39Q48 53 81 39L82 46Q56 65 18 48Z',gold)+path('M22 53Q49 68 78 53L64 68Q49 73 36 67Z',teal)+path('M46 76H54L52 86H49Z',dark)+path('M29 36Q39 29 47 29M29 40L39 35'))+path('M19 80Q8 87 30 88M67 83Q90 83 80 90M44 93Q59 95 71 91')],
  ['Il ponte dei pesci',
    path('M8 60Q48 5 92 55V70H80Q53 36 21 71H8Z',gold)+path('M9 58Q50 11 91 54M14 48V38M26 39V28M39 34V22M54 33V20M70 39V27M84 47V37M10 41Q49 3 90 40')+path('M16 58L24 63M26 47L32 54M40 39L43 48M55 38V46M69 43L65 49M82 51L74 55')+path('M9 78Q20 73 28 78T46 78T65 78T84 78M25 86Q35 82 44 86T63 86')+path('M35 65Q47 53 60 64L69 56V71L60 66Q45 77 35 65Z',teal)+circle(42,64,1.4,paper)+path('M48 61L46 67M51 62L50 66')],
  ['L’ombrello a righe',
    group('rotate(12 50 45)',path('M48 44H52V76Q53 87 46 90Q34 95 32 80L37 78Q38 88 44 85Q48 83 48 76Z',gold)+path('M8 52Q16 21 48 18L50 9 52 18Q82 20 93 52Q81 44 72 53Q61 44 50 53Q41 44 29 53Q21 46 8 52Z',red)+path('M29 53Q30 28 49 18Q38 36 50 53Q40 45 29 53ZM72 53Q67 28 52 18Q79 28 92 52Q80 45 72 53Z',paper)+path('M18 43Q25 31 31 30')+circle(50,17,2,teal))+path('M19 61L15 69M77 66L73 74M86 58L83 65',teal)],
  ['Lo zucchero filato',
    path('M38 52L50 91 55 90 54 48Z',gold)+path('M46 72L53 68M48 79L54 75M50 86L55 81')+path('M26 54Q13 48 19 38Q11 25 26 21Q26 10 39 13Q48 1 58 13Q73 8 76 20Q89 23 82 36Q90 49 77 54Q75 65 62 62Q52 73 43 62Q31 67 26 54Z',rose)+path('M23 37Q21 29 30 28Q28 21 37 21M40 20Q48 12 54 20M63 20Q72 18 72 26M35 35Q41 28 48 34M55 38Q65 32 71 38M27 45Q32 51 39 47M43 54Q51 59 58 52M65 53Q74 54 78 44')+star(17,65,.58)],
  ['La locomotiva tascabile',
    path('M14 64V37H39V55H74Q82 55 82 66V75H14Z',teal)+path('M10 32H41V39H10Z',red)+path('M20 42H32V54H20Z',paper)+path('M43 51H71Q82 56 82 65L78 69H42Z',red)+path('M59 51L56 35 52 33V28H69V33L67 35 66 51Z',dark)+path('M80 66L92 79H75Z',gold)+path('M57 71H81M12 73H77')+wheel(28,74,9)+wheel(53,74,9)+wheel(74,74,6)+path('M26 75L53 72',gold)+path('M61 24Q52 20 58 15Q65 13 61 8M67 22Q77 17 69 11')+path('M9 87H92M15 90L19 84M28 90L32 84M41 90L45 84M54 90L58 84M67 90L71 84M80 90L84 84')],
  ['Il bersaglio delle api',
    path('M39 59L26 90H33L46 65M57 61L72 90H78L64 58Z',dark)+circle(50,42,30,teal)+circle(50,42,23,paper)+circle(50,42,16,red)+circle(50,42,9,gold)+circle(50,42,3,ink)+path('M52 40L80 18 86 8 86 15 94 13 83 22Z',gold)+group('rotate(21 20 24)',oval(20,25,7,4,gold)+oval(17,19,4,3,paper)+oval(23,18,4,3,paper)+path('M18 22V28M22 22V28'))+path('M8 32Q8 38 14 38')],
  ['Il chiosco dei limoni',
    path('M21 39H26V77H21ZM73 39H78V77H73Z',dark)+path('M13 30L23 18H76L87 31V39H13Z',red)+repeat(4,i=>path('M'+(21+i*16)+' 19h8l-1 12h-12Z',paper))+path('M13 31H87V39Q83 45 77 39Q71 45 65 39Q58 45 52 39Q44 45 38 39Q32 45 26 39Q20 45 13 39Z',gold)+path('M15 68H85V75H15ZM20 75H80V91H20Z',teal)+path('M24 78H76V87H24Z',paper)+path('M28 66L30 51H42L44 66Z',blue)+path('M32 50V45H39V50Z',gold)+oval(52,63,7,4,gold)+oval(67,63,8,4,gold)+oval(61,56,6,4,gold)+path('M61 52Q64 45 70 48Q68 52 61 52Z',teal)+path('M32 82H43M59 82H70')+star(51,82,.6)],
  ['La bicicletta alta',
    circle(54,58,27,'none')+circle(54,58,24,'none')+ray(12,path('M54 58V34'),54,58)+circle(18,77,11,'none')+circle(18,77,8,'none')+ray(6,path('M18 77V69'),18,77)+path('M17 76Q23 50 38 47L54 57 58 28 53 18 61 15 70 19',teal)+path('M56 58L64 24 74 22M37 46L38 30M29 29Q39 25 48 29L44 33 32 33Z',red)+circle(54,58,3,gold)+path('M54 58L59 69H66M54 58L49 49H44')+path('M9 91H83')],
  ['La camera a soffietto',
    path('M49 57L31 91H36L50 67 52 91H56L55 67 72 91H77L58 57Z',gold)+path('M17 33L33 27 42 32V59L30 65 17 58Z',teal)+path('M38 33L61 29V57L38 59Z',red)+repeat(4,i=>path('M'+(39+5*i)+' 34l2 -3v26l-2 2Z',dark))+path('M59 26L73 23 82 28V56L72 61 59 57Z',teal)+oval(77,42,11,13,ink)+oval(79,42,7,9,blue)+oval(81,40,2,4,paper)+path('M22 30V23L28 21 32 24V28M16 39L9 38 9 53 16 53',red)+star(84,17,.75)+path('M29 35V54M26 37V53')],
  ['La foca equilibrista',
    circle(59,19,12,red)+path('M49 14Q61 18 65 29M56 7Q56 19 70 23',paper)+path('M57 32Q53 36 49 35Q40 31 37 39Q31 48 38 59Q43 69 37 75Q29 74 22 61Q14 61 16 69L22 77Q13 75 10 80Q17 89 35 87Q59 88 64 72Q68 60 59 48L57 43 65 37Z',blue)+path('M37 75Q52 70 54 55Q65 67 59 76Q51 88 35 86Z',paper)+path('M52 62Q64 63 72 80Q60 82 50 73Z',teal)+circle(48,40,1.8,ink)+circle(59,34,2,ink)+path('M53 41L63 43M52 44L60 48M34 79L23 82')],
  ['Il burattino di legno',
    path('M14 13Q49 20 86 11M22 15L25 52M47 16L49 32M78 14L74 49',hatch)+path('M36 49L45 47 60 49 63 67 54 72 39 67Z',teal)+path('M35 50L26 58 18 49 15 52 24 65 39 57M61 51L68 55 74 45 79 48 71 63 60 59',rose)+circle(26,60,2,gold)+circle(70,58,2,gold)+path('M40 68L46 70 40 82 34 88 30 85 35 79ZM52 71L59 67 64 79 59 88 54 86 57 80Z',gold)+path('M30 84L20 89 22 93 36 88ZM55 84L52 90 66 93 67 89Z',red)+path('M40 32Q47 27 56 33L59 37 69 39 58 41Q57 49 49 49Q40 46 40 38Z',rose)+path('M33 35L46 21 58 30 62 32Z',red)+circle(53,36,1.3,ink)+path('M49 43L55 44M44 54L50 58 55 53',paper)],
  ['La teiera musicante',
    path('M63 40Q85 24 89 43Q93 61 73 66L70 60Q86 53 82 44Q79 39 68 48Z',gold)+path('M25 51L15 34 6 35 12 41Q19 68 32 70Q43 87 65 77Q81 70 75 54Q72 42 58 37H44Q29 39 25 51Z',teal)+path('M26 54Q48 62 74 50L76 59Q48 71 27 62Z',paper)+path('M33 38Q45 21 62 37L66 40Q49 45 32 40Z',gold)+circle(49,29,4,red)+path('M37 77Q54 83 66 75L68 81Q49 89 36 81Z',red)+path('M12 28Q10 22 15 18M22 28V16L31 13V24')+oval(19,28,3,2,ink)+oval(28,24,3,2,ink)+star(54,58,.65)],
  ['Il pesce di vetro',
    path('M31 40L45 21 53 30 57 18 66 34M44 65L52 82 61 66',blue)+path('M11 41L29 46Q45 26 64 34Q82 39 92 52Q80 66 63 69Q46 73 29 59L10 69 15 54Z',teal)+path('M30 47L44 40 53 52 41 63 29 58 21 52ZM44 40L60 35 67 44 53 52ZM54 53L67 45 75 56 64 66 42 63Z',paper)+path('M29 48L24 56 16 63M15 45L21 52M42 63L50 53M67 44Q70 53 65 65')+circle(78,48,3,gold)+circle(79,48,1.2,ink)+path('M82 56L89 53')+circle(82,29,3,'none')+circle(88,19,2,'none')],
  ['La manina di biscotto',
    group('rotate(-10 49 49)',path('M29 71L18 54Q10 43 18 40Q23 38 31 48L29 26Q28 16 34 16Q40 15 41 28L42 34V18Q43 9 49 11Q54 11 54 22L55 33 59 19Q62 12 67 15Q72 18 68 30L65 40 72 28Q77 21 82 26Q84 29 80 38L73 57Q71 67 61 76L59 84 35 84Z',gold)+path('M34 76Q48 80 62 74L62 84Q48 92 33 85Z',red)+path('M35 47Q47 38 58 47Q67 54 54 64L49 69 44 65Q30 56 35 47Z',paper)+path('M41 49Q47 44 50 49Q56 45 59 50Q60 54 49 62Q39 55 41 49Z',red)+path('M20 45L26 51M34 23L36 38M49 18V32M64 22L60 37M76 30L70 42')+repeat(5,i=>circle(38+i*5,81+(i%2),1,paper)))],
  ['La campana dei premi',
    path('M25 16L66 11 78 19 68 25 28 29Z',teal)+path('M28 22L68 17M47 26L49 33M59 24L61 32')+path('M46 35Q63 23 70 39Q74 53 82 61L86 65Q78 77 43 82L36 77Q43 67 40 54Q37 43 46 35Z',gold)+path('M40 49Q54 43 70 43M42 55Q55 48 72 48M41 72Q60 70 79 59M46 57Q48 64 46 67M50 55L50 65')+oval(62,73,23,5,dark).replace('<ellipse ','<ellipse transform="rotate(-16 62 73)" ')+circle(64,78,6,red)+path('M26 43Q17 50 20 58M19 38Q9 48 12 57M83 36Q88 39 89 46')+star(24,73,.65)],
]

const paperStock = '<defs><pattern id="paper" width="7" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".45" fill="#806f47" opacity=".29"/><path d="M5 8h1.2" stroke="#674a35" stroke-width=".4" opacity=".22"/></pattern><pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 3L3 0M2 4L4 2" stroke="#342a24" stroke-width=".7"/></pattern></defs>'
const rect = (x,y,w,h,fill,rx=0) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>'
const lettering = (x,y,size,words,attrs='') => '<text x="'+x+'" y="'+y+'" font-size="'+size+'" '+attrs+'>'+words+'</text>'
function imageUrl(title, artwork) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="164" viewBox="0 0 120 164" role="img"><title>'+title+'</title>'+paperStock+artwork+'</svg>'
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
}
// Small details at the edges identify the setting without covering the silhouette.
const vignette = {
  stage: path('M7 23H25Q21 39 9 50L14 56 7 76ZM113 23H96Q100 38 111 47L107 53 114 72Z',red),
  sky: path('M6 48Q9 44 14 46Q18 39 23 45Q28 44 31 50H6ZM88 61Q91 54 96 58Q100 49 105 57Q111 54 114 62Z',paper),
  water: path('M5 103Q13 95 21 103T37 103M82 105Q90 97 98 105T114 105M8 111Q16 103 24 111M89 113Q97 105 105 113'),
  fair: path('M6 42Q22 38 34 31M16 40L20 46 23 37M26 36L31 40 33 32M87 31Q102 39 115 38M95 35L98 43 103 37'),
  workshop: path('M8 55V48L14 42M8 60V58M107 53L111 56V70M106 100L111 96V89')+circle(13,99,3,'none')+circle(105,44,2,'none'),
  orchard: path('M8 96Q18 81 13 68M12 85Q6 83 7 76Q14 79 12 85ZM15 78Q20 78 21 69Q16 70 15 78ZM110 82Q101 68 108 54M105 69Q101 69 98 61Q105 61 105 69ZM106 61Q114 58 113 53Q107 54 106 61Z')
}
const settings = [
  'fair','sky','stage','sky','water','orchard','orchard','workshop',
  'sky','water','stage','workshop','workshop','stage','fair','stage',
  'stage','sky','fair','sky','workshop','water','stage','fair',
  'stage','workshop','water','sky','fair','workshop','orchard','orchard',
  'workshop','workshop','water','stage','stage','water','fair','fair'
]
function face([name, drawing], id) {
  // Each pair is a flat lithographic ink and its pale companion stock.
  const editions = [
    ['#923e33','#eec2a4'], ['#1c5f60','#a9cebc'], ['#285272','#afcbcf'],
    ['#74475a','#dfb8b2'], ['#585331','#d8cc99'], ['#94502b','#f1cb85']
  ]
  const [inkColour, wash] = editions[id % editions.length]
  const number = String(id+1).padStart(2,'0')
  const arch = 'M6 119V49Q6 21 32 21H88Q114 21 114 49V119Z'
  const field = rect(0,0,120,164,paper,7)+rect(3,3,114,158,inkColour,5)+
    '<defs><clipPath id="window"><path d="'+arch+'"/></clipPath></defs>'+
    '<g clip-path="url(#window)">'+rect(5,20,110,100,wash)+
    circle(61,74,37,'#fff0c8')+
    '<g fill="'+inkColour+'" opacity=".15">'+repeat(12,i=>group('rotate('+i*30+' 61 74)',path('M61 74L51 -10H62Z',inkColour)))+'</g>'+
    '<g stroke="'+inkColour+'" stroke-width="1" opacity=".58">'+vignette[settings[id]]+'</g>'+
    path('M4 109Q37 99 60 105T116 101V121H4Z',inkColour)+'</g>'+
    '<path d="'+arch+'" fill="none" stroke="'+paper+'" stroke-width="1"/>'+
    rect(6,123,108,33,paper,2)
  const drawingLayer = '<g transform="translate(12 27) scale(.96)" stroke="'+ink+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+drawing+'</g>'
  const header = lettering(10,15.7,8,number,'fill="'+paper+'" font-family="Georgia,serif" font-weight="bold"')+
    lettering(60,15.7,5.8,'F I E R A','fill="'+paper+'" text-anchor="middle" font-family="Georgia,serif"')+
    star(106,12.5,.57,paper)
  const words = name.split(' ')
  let split = 1
  for(let i=2;i<words.length;i++){
    const longest = at=>Math.max(words.slice(0,at).join(' ').length,words.slice(at).join(' ').length)
    if(longest(i)<longest(split))split=i
  }
  const lines = name.length>15 ? [words.slice(0,split).join(' '),words.slice(split).join(' ')] : [name]
  const footer = lines.map((line,i)=>lettering(60,lines.length===1?143.4:135.9+i*13,Math.min(14,167/line.length),line,'font-family="Georgia,serif" font-weight="bold" fill="'+ink+'" text-anchor="middle"')).join('')
  return imageUrl(name,field+drawingLayer+header+footer+rect(0,0,120,164,'url(#paper)',7))
}
function back(deck) {
  const colour = deck === 0 ? '#933c38' : '#225e63'
  const pattern = deck === 0
    ? '<path d="M0 12L12 0l12 12-12 12zM6 12l6-6 6 6-6 6z"/><circle cx="12" cy="12" r="1"/>'
    : '<path d="M-12 12Q0 -8 12 12T36 12M-12 19Q0 -1 12 19T36 19M0 24Q12 4 24 24"/><circle cx="12" cy="8" r="1.4"/>'
  const texture = '<defs><pattern id="back" width="24" height="24" patternUnits="userSpaceOnUse"><g stroke="'+paper+'" fill="none" stroke-width=".8" opacity=".68">'+pattern+'</g></pattern></defs>'
  const emblem = deck === 0
    ? ray(8,path('M60 78Q51 56 60 51Q68 57 60 78Z',gold),60,82)+circle(60,82,6,paper)
    : path('M60 53L67 72 87 82 67 90 60 111 53 91 33 82 53 73Z',gold)+path('M60 56V82L67 73M83 82H60L66 91M60 107V82L53 91M37 82H60L53 74',paper)+circle(60,82,4,colour)
  const title = deck===0 ? 'Dorso del banco' : 'Dorso delle estrazioni'
  return imageUrl(title,texture+rect(0,0,120,164,paper,7)+rect(3,3,114,158,colour,5)+rect(8,8,104,148,'url(#back)',2)+
    '<g stroke="'+paper+'" stroke-width="1.2"><rect x="7" y="7" width="106" height="150" rx="3" fill="none"/>'+oval(60,82,33,39,colour)+oval(60,82,29,35,'none')+emblem+'</g>')
}
const faces = plates.map(face)
const backs = [back(0),back(1)]
function checkId(id, length) {
  if (!Number.isInteger(id) || id < 0 || id >= length) throw new RangeError('Carta fuori mazzo')
}
export function cardName(id) {
  checkId(id,plates.length)
  return plates[id][0]
}
export function cardImage(id) {
  checkId(id,faces.length)
  return faces[id]
}
export function backImage(deck) {
  checkId(deck,backs.length)
  return backs[deck]
}


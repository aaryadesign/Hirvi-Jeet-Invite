# Writes the calendar files for the three versions of the invitation into public/.
# Run from the project folder:  python3 scripts/make-ics.py
from datetime import datetime, timedelta

EVENTS = {
    'ganesh': ('Ganesh Pujan', '2027-01-25', '10:00', '12:00'),
    'haldi': ('Haldi', '2027-01-25', '14:00', '17:00'),
    'sangeet': ('Sangeet', '2027-01-25', '19:30', '23:30'),
    'baraat': ('Baraat Welcome', '2027-01-26', '11:00', '12:30'),
    'reception': ('Reception', '2027-01-26', '12:30', '15:00'),
    'pheras': ('Pheras', '2027-01-26', '17:00', '20:00'),
}
VERSIONS = {
    'wedding': (['ganesh', 'haldi', 'sangeet', 'baraat', 'reception', 'pheras'], ''),
    'evening': (['sangeet', 'reception', 'pheras'], '/evening'),
    'reception': (['reception'], '/reception'),
}
SITE = 'https://hirvi-jeet-invite.vercel.app'
LOC = 'Varay Grande\\, Mahavir Tapobhumi Square\\, Indore Road\\, Ujjain\\, Madhya Pradesh'


def utc(d, t):  # IST is UTC+5:30
    return (datetime.fromisoformat(f'{d}T{t}') - timedelta(hours=5, minutes=30)).strftime('%Y%m%dT%H%M%SZ')


for name, (keys, path) in VERSIONS.items():
    L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hirvi and Jeet//Wedding invitation//EN', 'CALSCALE:GREGORIAN',
         'METHOD:PUBLISH', "X-WR-CALNAME:Hirvi & Jeet's Wedding", 'X-WR-TIMEZONE:Asia/Kolkata']
    for k in keys:
        title, d, a, b = EVENTS[k]
        L += ['BEGIN:VEVENT', f'UID:hirvi-jeet-2027-{k}@hirvi-jeet-invite.vercel.app', 'DTSTAMP:20261202T000000Z',
              f'DTSTART:{utc(d, a)}', f'DTEND:{utc(d, b)}', f"SUMMARY:{title} · Hirvi & Jeet's Wedding", f'LOCATION:{LOC}',
              f'DESCRIPTION:Directions: https://maps.app.goo.gl/PijSTAWbsDKicdR77\\nInvitation: {SITE}{path}',
              f'URL:{SITE}{path}', 'END:VEVENT']
    L.append('END:VCALENDAR')
    with open(f'public/hirvi-jeet-{name}.ics', 'w', newline='') as f:
        f.write('\r\n'.join(L) + '\r\n')
    print(name, len(keys), 'events')

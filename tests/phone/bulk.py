import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *; from data import *
def devnow(): return datetime.datetime.strptime(sh('date +%Y-%m-%dT%H:%M:%S').strip(),'%Y-%m-%dT%H:%M:%S')
def setclock(dt): sh('settings put global auto_time 0; date '+dt.strftime('%m%d%H%M%Y.%S'))
def prefs(k):
    o=sh(f'cat /data/data/{APP}/shared_prefs/alarm_tone_store.xml'); 
    try: r=ET.fromstring(o[o.index('<?xml'):o.rindex('>')+1])
    except Exception: return None
    for n in r:
        if n.get('name')==k: return json.loads(n.text)
    return []
def grant(): 
    for p in ('POST_NOTIFICATIONS','ACTIVITY_RECOGNITION'): sh(f'pm grant {APP} android.permission.{p}')
GO=r'^(Allow|ALLOW|While using the app|Only this time)$'
HOME=r'Good (morning|afternoon|evening)'
def home(t=90): return wait(HOME,t)
def nocrash(): c,l=crashes(); return not c and not anr()
def tab(n): press(f'^{n}$',60)
clearlog()

# ---------- start and first run ----------
def t():
    sh(f'pm clear {APP}'); ms=start(); f=wait('Start fresh',150); return f is not None and nocrash(), f'{ms} ms'
check('first start on an empty phone shows the welcome',t)
def t():
    press('^Start fresh'); press('^Your name$|What should we call you'); sh("input text 'Asha'"); sh('input keyevent 4'); press('^Next$'); time.sleep(1); press('^(Skip|Next)$'); press('^Start$'); 
    for _ in range(6):
        ns=tree(); 
        if find(HOME,ns) is not None: break
        a=find(GO,ns)
        if a is not None: tap(a)
        elif find('Health Connect',ns) is not None: sh('input keyevent 4')
        time.sleep(2)
    time.sleep(6)
    for _ in range(3):
        a=find(GO)
        if a is not None: tap(a); time.sleep(3)
        elif find(HOME) is None: sh('input keyevent 4'); time.sleep(3)
    return home(60) is not None and nocrash(), 'greets: '+str([x for x in texts() if re.search(HOME,x)][:1])
check('welcome: name, skip, permissions, Home',t)

# ---------- with data ----------
def t():
    grant(); seed(base(devnow())); ms=start(); return home() is not None and wait('Asha',30) is not None, f'{ms} ms'
check('start with 90 days of data',t)
def t():
    o=[]
    for n,w in (('Steps','Steps'),('Water','more to drink|reached today'),('Screen','Screen|Usage'),('Others','Tap what you need'),('Settings','Daily goals|DAILY GOALS'),('Home',HOME)):
        tab(n); o.append((n,wait(w,40) is not None))
    return all(x for _,x in o) and nocrash(), [n for n,x in o if not x]
check('all six tabs open',t)
def ml(): 
    n=wait(r'^Water: [\d,]+ ml',30); return int(re.search(r'Water: ([\d,]+)',words(n)).group(1).replace(',',''))
def t():
    tab('Home'); a=ml(); press(r'^\+ 250 ml$'); time.sleep(3); b=ml(); press(r'^Undo$',8); time.sleep(3); c=ml(); return b==a+250 and c==a, f'{a} -> {b} -> undo {c}'
check('Home: + 250 ml, then Undo',t)
def t():
    a=ml(); press(r'^\+ 250 ml$'); sh('input keyevent 3'); time.sleep(3); sh(f'am kill {APP}'); time.sleep(1); alive=sh(f'pidof {APP}').strip(); start(); home(); time.sleep(2); b=ml(); return b==a+250, f'{a} -> {b}; process ended: {not alive}'
check('drink is kept when Android closes the app behind it',t)
def t():
    a=ml(); press(r'^\+ 250 ml$'); time.sleep(3); stop(); start(); home(); time.sleep(2); b=ml(); return b==a+250, f'{a} -> {b}'
check('drink is kept after a forced stop',t)
ROUTES={'medicines':'Add a medicine','medicine-edit':'How to remind me','body':'Body readings|readings','medical':'Doctor visits|visits','people':'Family|Emergency','papers':'Important papers|Insurance','measures':'Add a reading','habits':'Walk after dinner|Habit','dashboard':'chart|Steps|Blood','walk':'Reminders','emergency':'Emergency|Blood group','profile':'Name|About me','report':'doctor|question','guide':'normal|range','family':'Asha|Ravi|Family','records':'Doctor|visit|Add','labs':'Add a lab report','documents':'Passport','insurance':'policy|Insurance'}
def t():
    bad=[]
    for r,w in ROUTES.items():
        go(r); 
        if wait(w,45) is None: bad.append(r+': '+'/'.join(texts())[:80])
        shot('s_'+r); sh('input keyevent 4'); time.sleep(1)
        if APP not in focus(): bad.append(r+': back left the app'); start()
    return not bad and nocrash(), bad
check('19 more pages open, and Back works',t,look=True)

# ---------- pressing twice ----------
def meds(): return [m['name'] for m in assembled()['medicines']['items']]
def t():
    start(); home(); tab('Others'); press('^Medicines',30,2); wait('Add a medicine',30); time.sleep(2); sh('input keyevent 4'); time.sleep(2.5); f=find('Tap what you need'); return f is not None, 'after one Back: '+' / '.join(texts()[:3])
check('two quick taps on a tile open the page once',t)
def t():
    stop(); start(); home(); go('medicine-edit'); press('Metformin|^Name$'); sh("input text 'Twicetest'"); sh('input keyevent 4'); f=scroll_to('^Save$'); tap(f,2); time.sleep(4); n=meds().count('Twicetest'); return n==1, f'saved {n} time(s)'
check('two quick taps on Save add the medicine once',t)
def t():
    stop(); start(); home(); go('measures'); press('Add a reading'); wait('Save reading',30); ns=tree(); f=[n for n in ns if n.get('class')=='android.widget.EditText']
    for i,v in enumerate(('121','81','70')[:len(f)]): tap(f[i]); sh('input text '+v); sh('input keyevent 4')
    a=assembled()['readings']; tap(scroll_to('^Save reading$'),2); time.sleep(4); b=assembled()['readings']; return b==a+1, f'{a} -> {b}'
check('two quick taps on Save reading add it once',t)

# ---------- fields ----------
def t():
    stop(); start(); home(); go('medicine-edit'); wait('How to remind me'); tap(scroll_to('^Save$')); time.sleep(2); m=[x for x in texts() if re.search('name|Name|Enter|Type|Add',x)]; e=find('How to remind me|Save') is not None; return e and nocrash() and any('name' in x.lower() for x in m), m[-2:]
check('empty medicine: a clear message, nothing saved',t)
def t():
    press('Metformin|^Name$') if find('e.g. Metformin') is not None else tap(scroll_to('^Name$',up=True)); sh("input text '"+'Verylongname'*14+"'"); sh('input keyevent 4'); tap(scroll_to('^Save$')); time.sleep(3); go('medicines'); wait('Add a medicine'); shot('long_name'); return nocrash()
check('a 168-letter medicine name',t,look=True)

# ---------- look ----------
def look(tag,pages=('','steps','water','settings','medicines','medicine-edit','measures','documents')):
    stop(); start(); home(120)
    for p in pages: go(p); wait(ROUTES.get(p) or {'':HOME,'steps':'Steps','water':'to drink|reached','settings':'(?i)daily goals'}[p],45); time.sleep(1); shot(f'{tag}_{p or "home"}')
    return nocrash()
def t(): sh('cmd uimode night yes'); r=look('dark'); sh('cmd uimode night no'); return r
check('dark mode',t,look=True)
def t(): sh('settings put system font_scale 1.3'); r=look('big'); sh('settings put system font_scale 1.0'); return r
check('large letters',t,look=True)
def t():
    sh('wm size 720x1280; wm density 360'); newsize(); r=look('small'); sh('wm size reset; wm density reset'); newsize(); return r
check('small screen',t,look=True)
def t():
    stop(); start(); home(); tab('Water'); wait('to drink|reached'); sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); time.sleep(4); ok=find('to drink|reached') is not None; sh('settings put system user_rotation 0'); time.sleep(2); return ok and nocrash()
check('phone on its side',t)

# ---------- interruptions ----------
def t():
    stop(); start(); home(); go('medicine-edit'); press('Metformin|^Name$'); sh("input text 'Halfway'"); run(['adb','emu','gsm','call','5551234']); time.sleep(6); run(['adb','emu','gsm','cancel','5551234']); time.sleep(3); start(); a=wait('^Halfway$',20) is not None
    sh('input keyevent 3'); time.sleep(2); start(); b=wait('^Halfway$',20) is not None; sh('input keyevent 26'); time.sleep(3); sh('input keyevent 224; wm dismiss-keyguard'); time.sleep(2); c=wait('^Halfway$',20) is not None; return a and b and c, f'call {a}, home {b}, screen off {c}'
check('typed text survives a call, Home and the screen lock',t)
def t():
    sh('cmd connectivity airplane-mode enable'); stop(); start(); ok=home() is not None; sh('cmd connectivity airplane-mode disable'); return ok and nocrash()
check('no network',t)
def t():
    for p in ('POST_NOTIFICATIONS','ACTIVITY_RECOGNITION'): sh(f'pm revoke {APP} android.permission.{p}')
    start(); time.sleep(5)
    for _ in range(4):
        a=find(r'Don.t allow|DENY|Deny')
        if a is None: break
        tap(a); time.sleep(3)
    h=home(); tab('Steps'); wait('Steps',20); time.sleep(2); shot('no_permission'); r=[x for x in texts() if re.search('(?i)allow|permission|settings',x)]; grant(); return h is not None and nocrash() and len(r)>0, r[:2]
check('permissions taken away: works and says so',t)

# ---------- idle ----------
def t():
    stop(); start(); home(); time.sleep(12); q=lambda: sh(f"stat -c %Y.%y {DB} {DB}-wal {DB}-journal 2>/dev/null")
    k=[]; 
    for _ in range(5): k.append(q()); time.sleep(7)
    n=len(set(k)); s=sh('dumpsys sensorservice | grep -ic step_counter').strip(); return n<=2, f'{n-1} of 4 pauses had a write; step sensor lines: {s}'
check('nothing is written while the app just sits there',t)

# ---------- alarms ----------
T=devnow().replace(hour=11,minute=0,second=0)+datetime.timedelta(days=1)
def ring(meds,water=False,hm='11:00',overlay=True,lead=50,**k):
    h,m=map(int,hm.split(':')); at=T.replace(hour=h,minute=m); setclock(at-datetime.timedelta(minutes=12)); stop(); sh(f'appops set {APP} SYSTEM_ALERT_WINDOW '+('allow' if overlay else 'ignore'))
    d=base(devnow(),meds,water,**k); seed(d); sh(f'rm -f /data/data/{APP}/shared_prefs/alarm_tone_store.xml'); start(); home(); 
    for _ in range(20):
        it=prefs('items') or []
        if len([x for x in it if x['id'][0] in 'mw'])>=len(meds): break
        time.sleep(1.5)
    sh('input keyevent 3'); setclock(at-datetime.timedelta(seconds=6)); return it
def names(ns=None): return [w for w in texts(ns) if re.search('Time for|^Taken|^Skip|Snooze',w)]
def t():
    it=ring([med('a','Aspirin',['11:00'])]); f=wait('Time for Aspirin',60); shot('alarm_dose'); press('^Taken',20); time.sleep(3); start(); home(); time.sleep(5); s=assembled()['medicines']['log']; return f is not None and 'taken' in json.dumps(s), json.dumps(s)[:120]
check('medicine alarm: full screen, Taken is saved',t,look=True)
def two(meds,water,hm):
    ring(meds,water,hm); time.sleep(20); seen=[]
    for _ in range(4):
        ns=tree(); w=[x for x in texts(ns) if re.search(r'^\W*(Time for|Time to drink)|water',x)]; b=find('^Taken',ns) if find('^Taken',ns) is not None else find('^Done$',ns)
        if b is None: break
        seen.append((w or ['?'])[0].strip('|')); tap(b); time.sleep(4)
    return seen
def t(): s=two([med('a','Aspirin',['11:00']),med('b','Bisoprolol',['11:00'])],False,'11:00'); return any('Aspirin' in x for x in s) and any('Bisoprolol' in x for x in s), s
check('two medicines at the same minute: both are asked',t)
def t(): s=two([med('a','Aspirin',['12:00'])],True,'12:00'); return any('Aspirin' in x for x in s) and len(s)>1, s
check('medicine and water at the same minute: both are asked',t)
def t():
    ring([med('a','Aspirin',['11:00']),med('b','Bisoprolol',['11:01'])],hm='11:00'); wait('Aspirin',60); press('^Snooze',20); wait('Bisoprolol',90); press('^Snooze',20); time.sleep(2); z=[x.get('med') for x in prefs('items') if x['id'].startswith('snooze')]; return sorted(z)==['a','b'], f'snoozed alarms kept: {z}'
check('two snoozed medicines are both kept',t)
def t():
    ring([med('a','Aspirin',['11:00'])]); wait('Aspirin',60); press('^Snooze',20); time.sleep(1); start(); home(); go('medicines'); press('I took it',40); time.sleep(6); z=[x['id'] for x in prefs('items') if x['id'].startswith('snooze')]; return not z, f'still booked: {z}'
check('a snoozed medicine marked Taken in the app stays quiet',t)
def t():
    sh('input keyevent 26'); time.sleep(1); ring([med('a','Aspirin',['11:00'])],overlay=False); sh('input keyevent 223'); setclock(T-datetime.timedelta(seconds=4)); f=wait('Time for Aspirin',60); on='Awake' in sh('dumpsys power | grep mWakefulness='); shot('alarm_locked'); 
    if f is not None: press('^Taken',20)
    return f is not None and on, f'screen on: {on}'
check('alarm wakes a sleeping, locked phone',t,look=True)
def t():
    ring([med('a','Aspirin',['11:00'],'notification')]); sh(f'am kill {APP}'); time.sleep(15); sh('cmd statusbar expand-notifications'); f=wait('Aspirin',60); shot('notif'); tap(f); ok=wait('Add a medicine|Take today',60); sh('cmd statusbar collapse'); return ok is not None, focus()[-60:]
check('notification with the app closed opens Medicines',t)
def t():
    ring([],True,'12:00'); n=[x for x in prefs('items') if x['id'].startswith('w')]; b=int(sh(f'dumpsys alarm | grep -c "RTC_WAKEUP.*{APP}"').strip() or 0); return len(n)>20, f'{len(n)} water alarms saved, {b} lines at the phone'
check('water alarms are booked a week ahead',t)

# ---------- time ----------
def t():
    n=devnow().replace(hour=23,minute=58,second=30); setclock(n); seed(base(n)); start(); home(); press(r'^\+ 250 ml$'); time.sleep(3); a=ml(); setclock(n+datetime.timedelta(minutes=2)); sh('input keyevent 3'); time.sleep(2); start(); time.sleep(5); b=ml(); return a==250 and b==0, f'before midnight {a}, after {b}'
check('midnight: the new day starts at 0',t)
def t():
    z=sh('getprop persist.sys.timezone').strip(); sh('service call alarm 3 s16 Asia/Kolkata >/dev/null'); stop(); start(); ok=home() is not None; k=sh('getprop persist.sys.timezone').strip(); return ok and nocrash(), f'{z} -> {k}'
check('another time zone',t)

# ---------- lock ----------
def t():
    sh('locksettings set-pin 1111'); seed(base(devnow(),appLock=True)); start(); a=wait('is locked|PIN|Unlock',60); time.sleep(3); v=find(HOME) is None; sh('input text 1111; input keyevent 66'); b=home(40); return a is not None and v and b is not None, f'asked {a is not None}, hidden {v}, opened {b is not None}'
check('app lock: asks, hides, opens with the PIN',t)
def t():
    sh('locksettings clear --old 1111'); stop(); start(); b=home(40); return b is not None, ' / '.join(texts())[:140]
check('app lock with the phone lock removed: not shut out',t)

# ---------- load, privacy, random ----------
def mem(): m=re.search(r'TOTAL PSS:\s+(\d+)',sh(f'dumpsys meminfo {APP}')); return int(m.group(1))//1024 if m else 0
def t():
    seed(big(devnow())); start(); f=home(); time.sleep(5); ms=[]
    for _ in range(3): stop(); ms.append(start()); home(); time.sleep(2)
    a=ml(); press(r'^\+ 250 ml$'); time.sleep(4); b=ml(); return f is not None and b==a+250 and nocrash(), f'start {ms} ms, {a}->{b}'
check('10,000 drinks saved: opens and adds one more',t)
def t():
    a=mem()
    for _ in range(4):
        for n in ('Steps','Water','Screen','Others','Settings','Home'): tab(n)
    b=mem()
    for _ in range(4):
        for n in ('Steps','Water','Screen','Others','Settings','Home'): tab(n)
    c=mem(); return c<b*1.15, f'{a} -> {b} -> {c} MB'
check('memory does not grow round after round',t)
def t():
    l=run(['adb','logcat','-d']); pid=[x for x in l.splitlines() if re.search('ReactNativeJS',x)]; bad=[x for x in l.splitlines() if re.search('Asha Test|Metformin|Aspirin|X0000000',x) and 'uiautomator' not in x and 'input' not in x]; return not bad, f'{len(pid)} app log lines; private: {bad[:2]}'
check('nothing private in the log',t)
def t():
    seed(base(devnow())); start(); home(); clearlog(); o=sh(f'monkey -p {APP} -s 42 --throttle 200 --pct-syskeys 0 -v 2000',1500); c='CRASH' in o or 'ANR' in o or 'NOT RESPONDING' in o; m=re.findall(r'Events injected: (\d+)',o); stop(); start(); h=home(); return not c and nocrash() and h is not None, f'events {m}; '+' '.join(re.findall(r'// (?:CRASH|NOT RESP).*',o)[:2])
check('2,000 random touches',t)
open(OUT+'/results.txt','a').write('\n'.join(RES)+'\n'); print(f"--- {sum(r[:4]!='FAIL' for r in RES)} ok, {sum(r[:4]=='FAIL' for r in RES)} failed")

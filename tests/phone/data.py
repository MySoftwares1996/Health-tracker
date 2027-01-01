import datetime as D, random
random.seed(42)
def base(now, meds=None, water_alarm=False, **settings):
    d=lambda n:(now-D.timedelta(days=n)).strftime('%Y-%m-%d'); iso=lambda n,h:(now-D.timedelta(days=n)).strftime('%Y-%m-%dT')+f'{h:02}:15:00.000Z'
    return {'profile':{'displayName':'Asha Test','gender':'female','dob':'1988-03-02','createdAt':iso(400,8)},'settings':{'welcomed':True,**settings},
     'steps':{'goal':8000,'autoGoal':False,'heightCm':165,'weightKg':62,'daily':{d(i):random.randint(2000,11000) for i in range(0,90)},'hourly':{}},
     'water':{'goalMl':2500,'autoGoal':False,'glassMl':250,'log':{d(i):[{'id':f'w{i}-{k}','at':iso(i,8+k*2),'ml':250} for k in range(random.randint(3,6))] for i in range(1,90)},'remind':{'enabled':water_alarm,'everyMin':60,'from':'08:00','to':'21:00','stopAtGoal':True},'alarm':{'enabled':water_alarm,'snoozeMin':10}},
     'medicines':{'items':meds if meds is not None else [{'id':'m1','name':'Metformin','dose':'500 mg','times':['06:00','20:00'],'food':'after','startDate':d(60),'active':True,'alert':'notification','stock':12,'perDose':1,'refillAt':5},{'id':'m2','name':'Vitamin D','dose':'1 capsule','times':['09:00'],'food':'any','startDate':d(60),'active':True,'alert':'notification','stock':3,'perDose':1,'refillAt':5}],'log':{}},
     'habits':{'items':[{'id':'h1','name':'Walk after dinner','icon':'🚶','createdAt':iso(30,8)}],'places':[],'log':{}},
     'healthMeasures':{'people':[{'id':'p1','name':'Ravi','relation':'Father','dob':'1955-05-05','gender':'male'}],'readings':[{'id':f'r{i}','personId':'me' if i%2 else 'p1','kind':'bp' if i%3 else 'sugar_fasting','v':{'sys':118+i%30,'dia':76+i%15} if i%3 else {'value':90+i%60},'at':iso(i//3,7)} for i in range(120)]},
     'documents':{'items':[{'id':'d1','type':'Passport','title':'Passport','holder':'Asha','number':'X0000000','issuedOn':d(3600),'expiresOn':(now+D.timedelta(days=20)).strftime('%Y-%m-%d'),'remindDays':[30,7]}]}}
def big(now):
    b=base(now); d=lambda n:(now-D.timedelta(days=n)).strftime('%Y-%m-%d')
    b['water']['log']={d(i):[{'id':f'w{i}-{k}','at':d(i)+f'T{7+k}:15:00.000Z','ml':250} for k in range(8)] for i in range(1,1251)}   # 10,000 drinks
    b['steps']['daily']={d(i):random.randint(2000,11000) for i in range(1,1251)}
    return b
def med(id,name,times,alert='alarm',now=None): return {'id':id,'name':name,'dose':'1 tablet','times':times,'food':'any','startDate':'2026-01-01','active':True,'alert':alert,'stock':30,'perDose':1,'refillAt':5}

"""Offline smoke tests. Run from the repository root after building."""
import os, tempfile, zipfile
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--disable-gpu'])
 p=b.new_page(viewport={'width':1250,'height':820},offline=True)
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)

 def ready():
  p.wait_for_selector('#busy',state='hidden')
  p.wait_for_selector('#paper',state='visible')
 def select_tool(tool):
  target=p.locator('#tools [title="'+tool+'"]')
  if not target.is_visible():
   p.click('#allTools')
   target=p.locator('#grid [title="'+tool+'"]')
  target.click()
 def draw(tool,x,y,u,v):
  select_tool(tool);a=p.locator('#layer').bounding_box()
  p.mouse.move(a['x']+x*a['width'],a['y']+y*a['height']);p.mouse.down()
  p.mouse.move(a['x']+u*a['width'],a['y']+v*a['height'],steps=5);p.mouse.up()
 p.goto(Path('Leafdesk.html').resolve().as_uri()+'#sample');ready()
 p.click('#more');p.click('[title="Close document"]');p.wait_for_selector('#sample')
 assert '#' not in p.url
 print("Sample exits to home")
 p.click('#sample');ready()
 p.click('#next');ready()
 p.click('#export');p.fill('#range','4')
 assert p.is_disabled('#foot button')
 p.fill('#range',' ALL ');assert p.inner_text('#rangeInfo')=='3 pages selected'
 for label,count in [('Even',1),('Odd',2),('All',3),('Current',1)]:
  p.click('#presets [title="'+label+'"]');assert p.inner_text('#rangeInfo').startswith(str(count))
 p.fill('#name','CON.pdf')
 with p.expect_download() as ev:p.click('#foot button')
 d=ev.value;assert d.suggested_filename=='_CON.pdf',d.suggested_filename
 with fitz.open(d.path(),filetype='pdf') as doc:assert len(doc)==1 and 'ridge' in doc[0].get_text()
 print("Page shortcuts, range validation and portable filenames")
 select_tool("Text");p.locator('#layer').click(position={'x':90,'y':115})
 p.fill('#words','IndependentNote');p.keyboard.press('Control+Enter')
 p.wait_for_selector('#modal',state='hidden')
 before=p.locator('#layer').screenshot()
 p.keyboard.press('Shift+ArrowLeft');assert p.input_value('#current')=='2'
 assert before!=p.locator('#layer').screenshot()
 def search(q):
  p.keyboard.press('Control+f');p.fill('#query',q);p.keyboard.press('Enter')
  p.locator('#searchInfo').filter(has_text='matching page').or_(p.locator('#searchInfo').filter(has_text='No matches')).wait_for()
 search('IndependentNote');assert p.locator('#results button').count()==1
 p.click('#close')
 draw("Redact",.05,.1,.9,.28)
 search('ridge');assert 'skipped' in p.inner_text('#searchInfo') and 'ridge' not in p.inner_text('#results')
 p.click('#close')
 print("Keyboard editing, annotation search and protection of hidden text")
 p.set_viewport_size({'width':320,'height':568});p.click('#export')
 p.fill('#name','x'*240);p.check('#secure')
 assert p.locator('#modal').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
 p.fill('#pass1','testpassword');p.fill('#pass2','testpassword2');p.click('#foot button')
 assert 'same password' in p.inner_text('#note')
 p.click('#close');p.click('#export');assert not p.input_value('#pass1')
 assert not errors,errors
 print("Small phone layout, password validation and cleanup")
 p.reload()
 large=fitz.open()
 for i in range(120):large.new_page().insert_text((48,70),str(i+1))
 large.save(Path(temp)/'large.pdf')
 p.set_input_files('#files',Path(temp)/'large.pdf');ready()
 assert p.locator('#thumbs button').count()==120
 assert p.locator('#thumbs canvas[width="190"]').count()<12
 p.fill('#current','120');p.press('#current','Enter');ready()
 p.click('#panel');p.wait_for_selector('#thumbs button:last-child canvas[width="190"]')
 assert p.locator('#thumbs canvas[width="190"]').count()<20
 assert not errors,errors
 print("120-page document with on-demand mobile previews")
 b.close()

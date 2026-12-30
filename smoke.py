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
 p.goto(Path('Leafdesk.html').resolve().as_uri())
 def ready():
  p.wait_for_selector('#busy',state='hidden')
  p.wait_for_selector('#paper',state='visible')
 def export(fmt='pdf',mode='standard',pages=''):
  p.click('#export');p.select_option('#format',fmt);p.select_option('#mode',mode);p.fill('#range',pages)
  with p.expect_download() as ev:p.click('#foot button')
  d=ev.value
  out=Path(temp)/d.suggested_filename
  d.save_as(out);return out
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
 p.click('#sample');ready()
 assert p.locator('#thumbs button').count()==3
 p.click('[title="Text"]');p.locator('#layer').click(position={'x':120,'y':129})
 p.fill('#words','Hello');p.click('#foot button')
 p.click('#undo');ready();p.click('#redo');ready()
 draw('Box',.1,.1,.4,.15)
 normal=export();doc=fitz.open(normal);assert len(doc)==3 and 'Pacific' in doc[0].get_text()
 assert doc[0].get_images()
 print('Markup OK',doc.metadata,flush=True)
 doc.close()
 p.click('[title="Rotate 90°"]');ready()
 with fitz.open(export(pages='1')) as doc:assert doc[0].rotation==90 and len(doc)==1
 p.click('#undo');ready()
 with zipfile.ZipFile(export('split',pages='1,3')) as z:assert len(z.namelist())==2
 assert export('png',pages='2').read_bytes().startswith(b'\x89PNG')
 assert export('jpg',pages='1').read_bytes().startswith(b'\xff\xd8')
 with fitz.open(export(mode='small',pages='1')) as doc:assert not doc[0].get_text()
 print('Export formats OK',flush=True)
 draw('Redact',.04,.115,.85,.225)
 with fitz.open(export()) as doc:
  assert all(not page.get_text() for page in doc)
  assert max(doc[0].get_pixmap().pixel(125,150))<5
 draw('Crop',.04,.04,.55,.35)
 with fitz.open(export(pages='1')) as doc:assert 300<doc[0].rect.width<310
 print('Crop and redaction OK',flush=True)
 p.click('#insert');ready()
 p.click('[title="Duplicate page"]');ready();p.click('[title="Move earlier"]');ready()
 p.click('[title="Delete page"]');ready()
 assert p.locator('#count').inner_text()=='4'
 p.set_viewport_size({'width':390,'height':844});p.wait_for_timeout(300)
 assert not p.locator('aside').is_visible()
 assert p.locator('#export').bounding_box()['x']<390
 p.click('#panel');assert p.locator('aside').bounding_box()['y']>=50
 p.click('#panel');p.click('#theme')
 p.reload()
 d=fitz.open();a=d.new_page();a.insert_text((60,65),'Original line',fontsize=20);d.save(Path(temp)/'test.pdf')
 p.set_input_files('#files',[Path(temp)/'test.pdf',Path(temp)/'test.pdf']);ready()
 assert p.locator('#count').inner_text()=='2'
 select_tool("Edit");p.locator('#layer').click(position={'x':48,'y':33})
 p.fill('#words','Changed');p.click('#foot button')
 with fitz.open(export()) as doc:assert not doc[0].get_text() and 'Original line' in doc[1].get_text()
 assert not errors,errors
 print('Page controls, phone layout, merge and replace OK')
 p.reload()
 form=fitz.open()
 pg=form.new_page()
 w=fitz.Widget()
 w.field_name='Name'
 w.field_type=fitz.PDF_WIDGET_TYPE_TEXT
 w.rect=fitz.Rect(50,45,300,75)
 pg.add_widget(w)
 form.save(Path(temp)/'form.pdf')
 p.set_input_files('#files',Path(temp)/'form.pdf');ready()
 p.click('#more');p.click('[title="Fill PDF form"]')
 p.fill('#fields input','Sample');p.click('#foot button');ready()
 with fitz.open(export()) as doc:assert 'Sample' in doc[0].get_text()
 p.reload()
 p.click('#blank');ready()
 for tool in ['Draw','Circle','Arrow','Highlight']:
  draw(tool,.1,.1,.25,.25)
 p.click('[title="Sign"]')
 a=p.locator('#sign').bounding_box()
 p.mouse.move(a['x']+10,a['y']+12);p.mouse.down();p.mouse.move(a['x']+120,a['y']+55,steps=8);p.mouse.up()
 p.click('#foot button')
 p.locator('#layer').click(position={'x':120,'y':195})
 with fitz.open(export()) as doc:assert doc[0].get_images()
 p.set_input_files('#picture',Path(temp)/'Pacific field notes edited.png')
 ready()
 p.locator('#layer').click(position={'x':24,'y':45})
 with fitz.open(export(mode='flat')) as doc:assert doc[0].get_images()
 assert not errors,errors
 print('Form fill, drawing, signatures and image insertion OK')
 p.reload()
 p.set_viewport_size({'width':1250,'height':820})
 with p.expect_file_chooser() as fc:p.click('#quick [title="Split PDF"]')
 fc.value.set_files([Path(temp)/'test.pdf',Path(temp)/'form.pdf'])
 ready();assert p.input_value('#format')=='split'
 p.click('#close')
 p.locator('#thumbs button').first.drag_to(p.locator('#thumbs button').last)
 ready();assert p.input_value('#current')=='2'
 with fitz.open(export()) as doc:assert 'Original line' in doc[1].get_text()
 draw('Box',.1,.1,.2,.2)
 a=p.locator('#layer').bounding_box()
 p.mouse.move(a['x']+.2*a['width'],a['y']+.2*a['height']);p.mouse.down()
 p.mouse.move(a['x']+.4*a['width'],a['y']+.3*a['height'],steps=6);p.mouse.up()
 with fitz.open(export(pages='2',mode='flat')) as doc:
  pix=doc[0].get_pixmap()
  assert min(pix.pixel(round(pix.width*.4),round(pix.height*.2)))<180
 assert not errors,errors
 print('Split shortcut, drag reorder and resizing OK')
 b.close()

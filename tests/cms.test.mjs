import test from 'node:test';
import assert from 'node:assert/strict';
import { blankContent, contentButton, contentError, contentFileError, positionedContent } from '../src/lib/cms-model.ts';

const ready = page => ({...blankContent(page),title:'A useful lesson',caption:'A short introduction.',cover_path:'admin/cover.png',body:'Full article text.'});
test('page selection assigns the matching call to action',()=>{
  assert.equal(contentButton(ready('Blog')),'Read article');
  assert.equal(contentButton(ready('Tutorials')),'View tutorial');
  assert.equal(contentButton({...ready('Tutorials'),media_type:'video'}),'Watch tutorial');
  assert.equal(contentButton(ready('E-Book Store')),'Download e-book');
  assert.equal(contentButton({...ready('E-Book Store'),price:299}),'Buy e-book');
});
test('incomplete content can be saved as a draft but cannot be published',()=>{
  const item={...blankContent('Blog'),title:'Draft'};
  assert.equal(contentError(item),'');
  assert.match(contentError(item,{},true),/caption/);
  assert.match(contentError({...ready('Blog'),body:''},{},true),/article text/);
  assert.equal(contentError(ready('Blog'),{},true),'');
});
test('only tutorial posts accept video and selected files satisfy publish requirements',()=>{
  const video={...ready('Tutorials'),media_type:'video',cover_path:''};
  assert.match(contentError(video,{},true),/video/);
  assert.equal(contentError(video,{media:{type:'video/mp4',size:100}},true),'');
  assert.match(contentError({...ready('Blog'),media_type:'video'}),/Tutorials only/);
  assert.match(contentError({...ready('Blog'),price:10}),/Only e-books/);
});
test('free ebooks need a PDF while paid ebooks require a secure delivery checkout',()=>{
  const item=ready('E-Book Store');
  assert.match(contentError(item,{},true),/PDF/);
  assert.equal(contentError(item,{document:{type:'application/pdf',size:100}},true),'');
  assert.match(contentError({...item,price:299},{},true),/checkout link/);
  assert.match(contentError({...item,price:299,checkout_url:'javascript:alert(1)'},{},true),/HTTPS/);
  assert.equal(contentError({...item,price:299,checkout_url:'https://example.com/checkout'},{},true),'');
  assert.match(contentError({...item,price:NaN}),/price/);
  assert.match(contentError({...item,price:-1}),/price/);
});
test('file type and size limits reject unsupported and empty uploads',()=>{
  assert.match(contentFileError({type:'image/svg+xml',size:100},'cover'),/PNG/);
  assert.match(contentFileError({type:'image/png',size:6*1024*1024},'cover'),/5 MB/);
  assert.match(contentFileError({type:'video/mp4',size:51*1024*1024},'media'),/50 MB/);
  assert.match(contentFileError({type:'application/pdf',size:21*1024*1024},'document'),/20 MB/);
  assert.match(contentFileError({type:'image/png',size:0},'cover'),/1 byte/);
  assert.equal(contentFileError({type:'video/webm',size:1024},'media'),'');
});

test('custom page button text overrides defaults and validates its length',()=>{
  assert.equal(contentButton({...ready('Blog'),button_label:'  Read more  '}),'Read more');
  assert.equal(contentButton({...ready('Tutorials'),media_type:'video',button_label:''}),'Watch tutorial');
  assert.match(contentError({...ready('Blog'),button_label:'x'.repeat(61)}),/button text/);
});
test('post order separates start/end groups and puts newly saved end posts last',()=>{
  const items=[{...ready('Blog'),id:'a',placement:'end',updated_at:'2026-12-01'},
    {...ready('Blog'),id:'b',placement:'start',updated_at:'2026-12-02'},
    {...ready('Blog'),id:'c',placement:'end',updated_at:'2026-12-03'},
    {...ready('Blog'),id:'d',placement:'start',updated_at:'2026-12-04'}];
  assert.deepEqual(positionedContent(items,'start').map(item=>item.id),['d','b']);
  assert.deepEqual(positionedContent(items,'end').map(item=>item.id),['a','c']);
  assert.equal(items[0].id,'a');
  assert.match(contentError({...ready('Blog'),placement:'middle'}),/At start/);
});

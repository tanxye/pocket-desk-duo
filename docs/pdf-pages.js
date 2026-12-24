// PDF offsets are byte positions. All syntax is ASCII and image data is binary.
export function pdfDocument(images) {
  const parts=[],offsets=[0];
  let length=0;
  function write(chunk){parts.push(chunk);length+=typeof chunk==="string"?chunk.length:chunk.size}
  function obj(value,stream) {
    const id=offsets.length;
    offsets.push(length);
    write(id+" 0 obj\n"+value+"\n");
    if(stream){write("stream\n");write(stream);write("\nendstream\n")}
    write("endobj\n");
  }
  write("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj("<< /Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"] >>");
  for(const [i,image] of images.entries()) {
    const id=3+i*3;
    obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R >>");
    obj("<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+image.size+" >>",image);
    const commands="q 595 0 0 842 0 0 cm /Im Do Q";
    obj("<< /Length "+commands.length+" >>",commands);
  }
  const start=length;
  write("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const offset of offsets.slice(1))write(String(offset).padStart(10,"0")+" 00000 n \n");
  write("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}

using System.Reflection.Metadata; using System.Reflection.Metadata.Ecma335; using System.Reflection.PortableExecutable;
// usage: refcheck <runtimeDir>   checks every TypeRef/MemberRef of WindBotAndroid.dll resolves in <runtimeDir>
var dir = args[0];
var cache = new Dictionary<string, MetadataReader?>(); var keep = new List<PEReader>();
MetadataReader? Load(string n){ if(cache.TryGetValue(n,out var r)) return r; var p=Path.Combine(dir,n+".dll"); if(!File.Exists(p)) return cache[n]=null; var pe=new PEReader(File.OpenRead(p)); keep.Add(pe); return cache[n]=pe.GetMetadataReader(); }
// find defining assembly+typedef for (assembly, ns, name), following type forwarders
(MetadataReader, TypeDefinitionHandle)? FindType(string asm, string ns, string name, int depth=0){
  var md=Load(asm); if(md==null||depth>8) return null;
  foreach(var h in md.TypeDefinitions){ var t=md.GetTypeDefinition(h); if(md.GetString(t.Name)==name && md.GetString(t.Namespace)==ns) return (md,h); }
  foreach(var h in md.ExportedTypes){ var e=md.GetExportedType(h); if(md.GetString(e.Name)==name && md.GetString(e.Namespace)==ns && e.Implementation.Kind==HandleKind.AssemblyReference){
      var ar=md.GetAssemblyReference((AssemblyReferenceHandle)e.Implementation); return FindType(md.GetString(ar.Name),ns,name,depth+1);} }
  return null; }
var main=Load("WindBotAndroid")!; int bad=0; var seen=new HashSet<string>();
void Fail(string s){ if(seen.Add(s)){ bad++; Console.WriteLine("MISSING "+s);} }
(string asm,string ns,string name)? Scope(EntityHandle h){ if(h.Kind!=HandleKind.TypeReference) return null; var tr=main.GetTypeReference((TypeReferenceHandle)h);
  if(tr.ResolutionScope.Kind!=HandleKind.AssemblyReference) return null; var ar=main.GetAssemblyReference((AssemblyReferenceHandle)tr.ResolutionScope);
  return (main.GetString(ar.Name), main.GetString(tr.Namespace), main.GetString(tr.Name)); }
foreach(var h in main.TypeReferences){ var s=Scope(h); if(s==null) continue; if(FindType(s.Value.asm,s.Value.ns,s.Value.name)==null) Fail($"type {s.Value.ns}.{s.Value.name} [{s.Value.asm}]"); }
foreach(var h in main.MemberReferences){ var m=main.GetMemberReference(h); var s=Scope(m.Parent); if(s==null) continue; var f=FindType(s.Value.asm,s.Value.ns,s.Value.name); if(f==null) continue;
  var (md,th)=f.Value; var td=md.GetTypeDefinition(th); string name=main.GetString(m.Name); bool ok=false;
  if(m.GetKind()==MemberReferenceKind.Method){ foreach(var mh in td.GetMethods()) if(md.GetString(md.GetMethodDefinition(mh).Name)==name){ok=true;break;} }
  else { foreach(var fh in td.GetFields()) if(md.GetString(md.GetFieldDefinition(fh).Name)==name){ok=true;break;} }
  if(!ok) Fail($"member {s.Value.ns}.{s.Value.name}::{name}"); }
Console.WriteLine(bad==0? "OK: every type/member reference resolves" : $"{bad} missing");
return bad==0?0:1;

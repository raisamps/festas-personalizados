$ErrorActionPreference = 'Stop'
$b = 'http://localhost:3100/api'
function Call($m, $p, $body, $tok) {
  $h = @{}; if ($tok) { $h.Authorization = "Bearer $tok" }
  $args2 = @{ Method = $m; Uri = "$b$p"; Headers = $h; ContentType = 'application/json' }
  if ($body) { $args2.Body = ($body | ConvertTo-Json -Depth 8) }
  Invoke-RestMethod @args2
}
function Check($name, $cond) { if ($cond) { "OK   $name" } else { "FALHA $name"; $script:fail = $true } }

$s = Call GET '/auth/status'
Check 'status needsSetup' ($s.needsSetup -eq $true)
try { Call GET '/supplies' | Out-Null; Check 'rota protegida sem token' $false } catch { Check 'rota protegida sem token' ($_.Exception.Response.StatusCode.value__ -eq 401) }

$r = Call POST '/auth/register' @{ name = 'Teste'; email = 'teste@ex.com'; password = 'senha123' }
$t = $r.token
Check 'registro devolve token' ([bool]$t)
try { Call POST '/auth/register' @{ name = 'X'; email = 'x@ex.com'; password = 'senha123' } | Out-Null; Check 'segundo registro exige login' $false } catch { Check 'segundo registro exige login' ($_.Exception.Response.StatusCode.value__ -eq 401) }
$l = Call POST '/auth/login' @{ email = 'teste@ex.com'; password = 'senha123' }
Check 'login' ([bool]$l.token)

$m = Call POST '/machines' @{ name = 'Corte'; type = 'Corte'; hourlyCost = 6 } $t
$papel = Call POST '/supplies' @{ name = 'Papel'; unit = 'folha'; unitCost = 1; initialQty = 10; minQty = 5 } $t
$fita = Call POST '/supplies' @{ name = 'Fita'; unit = 'm'; unitCost = 0.5; initialQty = 100; minQty = 5 } $t
$occ = (Call GET '/occasions' $null $t) | Where-Object name -eq 'Batizado'
Check 'ocasiao Batizado existe' ([bool]$occ)

$p = Call POST '/products' @{ name = 'Tag'; occasionId = $occ.id; machineId = $m.id; price = 5; laborMinutes = 30; laborHourlyRate = 20
  recipe = @(@{ supplyId = $papel.id; quantity = 1 }, @{ supplyId = $fita.id; quantity = 2 }) } $t
$pd = Call GET "/products/$($p.id)" $null $t
# insumos 1*1 + 2*0.5 = 2 ; maquina 6*0.5 = 3 ; mao de obra 20*0.5 = 10 ; total 15
Check 'custo da ficha tecnica = 15' ($pd.cost.total -eq 15)
Check 'ficha com 2 insumos' ($pd.recipe.Count -eq 2)

$c = Call POST '/customers' @{ name = 'Maria'; phone = '11999990000' } $t
$o = Call POST '/orders' @{ customerId = $c.id; occasionId = $occ.id; eventDate = '2027-03-20'; dueDate = '2027-03-10'; discount = 5
  items = @(@{ productId = $p.id; description = 'Tag batizado'; quantity = 4; unitPrice = 5 }) } $t
$od = Call GET "/orders/$($o.id)" $null $t
Check 'total do pedido = 15 (20 - 5)' ($od.total -eq 15)
Check 'custo congelado = 60' ($od.cost -eq 60)

$st = Call PATCH "/orders/$($o.id)/status" @{ status = 'producao' } $t
Check 'producao aponta falta de papel (precisa 4, tem 10 => sem falta)' ($st.shortages.Count -eq 0)
$sup = Call GET '/supplies' $null $t
Check 'baixa: papel 10 -> 6' ((($sup | Where-Object id -eq $papel.id).stockQty) -eq 6)
Check 'baixa: fita 100 -> 92' ((($sup | Where-Object id -eq $fita.id).stockQty) -eq 92)
$st2 = Call PATCH "/orders/$($o.id)/status" @{ status = 'pronto' } $t
$sup = Call GET '/supplies' $null $t
Check 'nao baixa duas vezes' ((($sup | Where-Object id -eq $papel.id).stockQty) -eq 6)
try { Call PUT "/orders/$($o.id)" @{ customerId = $c.id; items = @(@{ description = 'x'; quantity = 1; unitPrice = 1 }) } $t | Out-Null; Check 'edicao bloqueada apos baixa' $false } catch { Check 'edicao bloqueada apos baixa' ($_.Exception.Response.StatusCode.value__ -eq 409) }

Call POST "/orders/$($o.id)/payments" @{ amount = 6; date = '2027-01-05'; description = 'Sinal' } $t | Out-Null
$od = Call GET "/orders/$($o.id)" $null $t
Check 'saldo = 9 apos sinal de 6' ($od.balance -eq 9)

$cal = Call GET '/calendar?from=2027-03-01&to=2027-03-31' $null $t
Check 'calendario traz entrega e festa' ($cal.Count -eq 2)
Call POST '/transactions' @{ type = 'despesa'; amount = 20; category = 'Material'; description = 'Compra'; date = '2027-01-06' } $t | Out-Null
$f = Call GET '/finance/summary' $null $t
Check 'financeiro: a receber = 9' ($f.receivable -eq 9)

Call PATCH "/orders/$($o.id)/status" @{ status = 'cancelado' } $t | Out-Null
$sup = Call GET '/supplies' $null $t
Check 'cancelar estorna o estoque (papel volta a 10)' ((($sup | Where-Object id -eq $papel.id).stockQty) -eq 10)
$d = Call GET '/dashboard' $null $t
Check 'dashboard responde' ($null -ne $d.ordersByStatus)

if ($script:fail) { 'RESULTADO: COM FALHAS'; exit 1 } else { 'RESULTADO: TUDO OK' }

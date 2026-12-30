set -e
export STRIPE_SECRET_KEY="" SMTP_HOST=""

export TRAVIO_HOME=$(mktemp -d)
bash start-travio.sh &
pid=$!
trap 'kill -TERM "$pid" || true' EXIT
for i in {1..30};do if curl -sf http://127.0.0.1:5055/api/health;then break;fi;sleep 1;done
node smoke.cjs
kill -TERM "$pid"
wait "$pid"
trap - EXIT
bash start-travio.sh promote trav@example.org
bash start-travio.sh &
pid=$!
trap 'kill -TERM "$pid" || true' EXIT
for i in {1..30};do if curl -sf http://127.0.0.1:5055/api/health;then break;fi;sleep 1;done
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const api='http://127.0.0.1:5055/api/'
const {token}=await (await fetch(api+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'trav@example.org',password:'Test-only-987'})})).json()
const get=async route=>(await fetch(api+route,{headers:{authorization:'Bearer '+token}})).json()
assert.equal((await get('admin')).count,3)
assert.equal((await get('messages')).length,2)
assert.equal((await get('me')).wishlist.length,1)
console.log('Restart, admin login, inbox and persistence passed')
JS

package inc.aden.omniforge;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Device-local records. No accounts, network sync or private transcript logging. */
public final class LocalHistory {
    private static final int MAX_MESSAGES=80;
    private static final int MAX_TEXT_LENGTH=6000;
    private static final int MAX_ENGINE_LENGTH=60;
    // Reserve up to six serialized bytes per UTF-16 unit plus JSON structure.
    static final int MAX_BACKUP_BYTES=3_000_000;
    private final SharedPreferences store;
    private final List<JSONObject> records=new ArrayList<>();
    LocalHistory(Context context){
        store=context.getSharedPreferences("michelle_local_v1",Context.MODE_PRIVATE);
        try {
            JSONArray data=new JSONArray(store.getString("history","[]"));
            for(int i=0;i<data.length();i++){
                JSONObject item=data.optJSONObject(i);
                if(item!=null && ("user".equals(item.optString("role"))||"michelle".equals(item.optString("role"))))
                    records.add(item);
            }
        }catch(JSONException ignored){}
        trim(records);
    }
    synchronized List<JSONObject> messages(){return new ArrayList<>(records);}
    synchronized boolean add(String role,String text,String engine){
        if(!"user".equals(role)&&!"michelle".equals(role))throw new IllegalArgumentException("Role");
        try{
            JSONObject msg=new JSONObject();
            msg.put("role",role);msg.put("text",text.substring(0,Math.min(text.length(),MAX_TEXT_LENGTH)));
            msg.put("engine",engine);msg.put("at",System.currentTimeMillis());
            List<JSONObject> updated=new ArrayList<>(records);
            updated.add(msg);
            trim(updated);
            return replace(updated);
        }catch(JSONException e){return false;}
    }
    synchronized boolean clear(){return replace(Collections.emptyList());}
    synchronized String exportJSON(){
        JSONObject data=new JSONObject();
        try{
            data.put("format","omniforge-android-lite-v1");
            data.put("messages",new JSONArray(records));
            return data.toString(2);
        }catch(JSONException e){return "{}";}
    }
    /** Replace only after verifying the entire backup and writing it successfully. */
    synchronized int importJSON(String json) throws JSONException {
        if(json==null || json.length()>MAX_BACKUP_BYTES)throw new JSONException("Backup is too large.");
        JSONObject root=new JSONObject(json);
        if(!"omniforge-android-lite-v1".equals(root.optString("format")))throw new JSONException("Unsupported backup format.");
        JSONArray values=root.optJSONArray("messages");
        if(values==null || values.length()>MAX_MESSAGES)throw new JSONException("Backup must contain at most 80 messages.");
        List<JSONObject> validated=new ArrayList<>();
        for(int i=0;i<values.length();i++){
            JSONObject source=values.optJSONObject(i);
            if(source==null)throw new JSONException("Invalid message in backup.");
            String role=source.optString("role");
            if(!"user".equals(role)&&!"michelle".equals(role))throw new JSONException("Invalid message role.");
            Object text=source.opt("text");
            if(!(text instanceof String))throw new JSONException("Message text must be a string.");
            if(((String)text).length()>MAX_TEXT_LENGTH)throw new JSONException("A message exceeds the allowed length.");
            Object engine=source.isNull("engine")?"RESTORED":source.opt("engine");
            if(!(engine instanceof String)||((String)engine).length()>MAX_ENGINE_LENGTH)
                throw new JSONException("Invalid engine label.");
            JSONObject clean=new JSONObject();
            clean.put("role",role);clean.put("text",text);clean.put("engine",engine);
            clean.put("at",source.optLong("at",0));
            validated.add(clean);
        }
        if(!replace(validated))throw new JSONException("Device storage could not save the restored backup.");
        return records.size();
    }
    private static void trim(List<JSONObject> messages){
        while(messages.size()>MAX_MESSAGES)messages.remove(0);
    }
    private boolean replace(List<JSONObject> updated){
        if(!store.edit().putString("history",new JSONArray(updated).toString()).commit()){
            // SharedPreferences updates its memory cache even if the disk write fails.
            store.edit().putString("history",new JSONArray(records).toString()).apply();
            return false;
        }
        records.clear();
        records.addAll(updated);
        return true;
    }
}

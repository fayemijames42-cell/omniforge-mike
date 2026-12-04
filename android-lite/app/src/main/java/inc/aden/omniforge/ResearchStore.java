package inc.aden.omniforge;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

/** A separate, bounded cache. Research findings never create conversation messages. */
final class ResearchStore {
    private static final Object LOCK=new Object();
    private static final String ENABLED="enabled";
    private static final String GENERATION="generation";
    private final SharedPreferences store;

    ResearchStore(Context context){
        store=context.getSharedPreferences("michelle_research_v1",Context.MODE_PRIVATE);
    }

    boolean enabled(){return store.getBoolean(ENABLED,false);}
    long generation(){return store.getLong(GENERATION,0);}

    boolean setEnabled(boolean enabled){
        synchronized(LOCK){
            if(enabled==enabled())return true;
            return change(enabled);
        }
    }

    boolean clear(){
        synchronized(LOCK){return change(enabled());}
    }

    private boolean change(boolean enabled){
        return store.edit().clear().putBoolean(ENABLED,enabled).putLong(GENERATION,generation()+1).commit();
    }

    Record read(String title){
        try{
            JSONObject value=new JSONObject(store.getString(title,"{}"));
            long time=value.optLong("checked");
            String text=value.optString("extract");
            return time>0&&!text.isEmpty()?new Record(text,time):null;
        }catch(JSONException invalid){return null;}
    }

    void write(String title,String extract,long checked,long generation) throws JSONException{
        synchronized(LOCK){
            if(!enabled()||generation()!=generation)return;
            store.edit().putString(title,new JSONObject().put("extract",extract)
                    .put("checked",checked).toString()).apply();
        }
    }

    static final class Record {
        final String extract;
        final long checked;
        Record(String extract,long checked){this.extract=extract;this.checked=checked;}
    }
}
